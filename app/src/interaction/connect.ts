// The Connect tool (`dec_connect_tool`): mating features on the seam of two bodies. So far a lip: two rim faces that lie on each other give a History step `lip`, one side raised and the other grooved.
import type { Command } from "../operation/commands.ts";
import type { Scene } from "../operation/scene.ts";
import { formatId } from "../shared/ref.ts";
import { layFace, defaultLayout, layOut } from "./connectlayout.ts";
import type { Ref } from "../shared/ref.ts";
import { outlineText, flatten, spin, turnsOf, placeText, placeOfText, type PlaceSpec } from "./engine.ts";
import type { Vec3 } from "../math/vec.ts";
import { bodyIdOf } from "./reshape.ts";
import { settings } from "../shared/settings.ts";

export const CONNECT_ID = "tool:connect";

/** A flat body face that can take a lip: how the step keeps it, whose it is, and the outer edge and largest opening in the face's own two numbers (`flatten`; null: no opening). */
interface Rim { /** the longest side and the area of the face's outline */ long: number; area: number; ref: Ref; name: string; on: Vec3; body: string; n: Vec3; d: number; outer: Pt[] | null; opening: Pt[] | null; wall: number | null; span: number }
export interface ConnectFaces { a: string; abody: string; b: string; bbody: string; /** the thinnest wall of the two rims; null: one of the faces has no opening */ wall: number | null; /** the shortest width of the two faces */ span: number; /** the two faces do not lie on each other: each is cut to fit where it is, the second turned `twist` degrees to the first (worked out by `fitted`) */ apart: { first: Ref; second: Ref } | null; twist?: number; /** the longest side of the smaller face */ long: number; /** two solid faces that lie on each other: a board's end on another's side, or end to end; else null */ meet: "corner" | "end" | null; /** the two faces as parts, and which is the smaller one, that the parts are laid on */ refs: [Ref, Ref] | null; lay: "a" | "b"; /** one face alone, paired later */ alone?: boolean; /** and a part made to mate with it: its thickness */ make?: number; /** the smaller face differs from the larger and they stand apart: where it goes on it */ place?: PlaceSpec; /** the two faces differ in size */ differ?: boolean }
export type ConnectKind = "lip" | "tongue" | "pegs" | "pins" | "hook" | "rail" | "finger" | "dovetail" | "mitre" | "halflap" | "scarf" | "fingerscarf";
export interface LipValues { kind: ConnectKind; width: number; height: number; gap: number; count: number; /** how far a bead on a lip or tongue catches, mm; 0: no bead */ snap: number; flip: boolean; /** pegs and pins: their cross section; a hexagon's width is across its flats */ shape?: "round" | "hex"; /** a hexagon turned this far about its own axis from peak up, degrees */ turn?: number }
/** The connectors the two faces can take: a lip and a tongue go round a rim; a dovetail rail needs solid faces; the board joints need two solid faces that lie on each other. */
export const kindsFor = (f: ConnectFaces): ConnectKind[] => [
  ...(f.wall === null ? (["pegs", "pins", "hook", "rail"] as const) : (["lip", "tongue", "pegs", "pins", "hook"] as const)),
  ...(f.meet === "corner" ? (["finger", "dovetail", "mitre"] as const) : f.meet === "end" ? (["halflap", "scarf", "fingerscarf"] as const) : []),
];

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

const onlyBody = (s: Scene): string | undefined => {
  const all = Object.values(s.parts).filter((p) => p?.kind === "body");
  return all.length === 1 && all[0]!.kind === "body" ? all[0]!.id : undefined;
};
const rimAt = (s: Scene, ref: Ref): Rim | null => {
  const p = s.parts[ref];
  if (p?.kind !== "plane" || p.origin !== "body" || !p.kernelPlane || p.curved || p.rounded || !p.mesh || p.mesh.length < 9) return null;
  const body = p.of ? bodyIdOf(s, p.of) : onlyBody(s); // (of one body alone, its faces do not say which they are on)
  if (!body) return null;
  const { n, d } = p.kernelPlane;
  const on = [0, 1, 2].map((i) => (p.mesh![i]! + p.mesh![i + 3]! + p.mesh![i + 6]!) / 3) as unknown as Vec3; // (a point on the face itself: the middle of one of its triangles)
  const [outer, opening] = loopsOf(p.mesh, n);
  const wall = outer && opening ? Math.min(...distances(opening, outer), ...distances(outer, opening)) : null;
  const sides = (outer ?? []).length ? [0, 1].map((i) => Math.max(...outer!.map((q) => q[i]!)) - Math.min(...outer!.map((q) => q[i]!))) : [10];
  return { ref, name: p.stable ?? "", on, body, n, d, outer, opening, wall, span: Math.min(...sides), long: Math.max(...sides), area: outer ? figure(outer).area : 0 };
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
  if (!a.opening && !b.opening) { // (solid faces: the middle of the smaller lies on the larger, wherever on it: a board's end near a corner stays where it is)
    const [small, big] = a.area < b.area ? [a, b] : [b, a];
    const at = flatten(big.n, lift(small, figure(small.outer!).middle) as unknown as number[]);
    return [0, 1].every((i) => at[i]! >= Math.min(...big.outer!.map((q) => q[i]!)) - 1e-3 && at[i]! <= Math.max(...big.outer!.map((q) => q[i]!)) + 1e-3);
  }
  const [p, q] = [lift(a, figure(la).middle), lift(b, figure(lb).middle)];
  // (rims lie one over the other)
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < (a.wall !== null && b.wall !== null ? Math.min(a.wall, b.wall) : Math.max(a.span, b.span)) / 2;
};

/** Whether this is a face a connector can go on. */
export const isConnectFace = (s: Scene, ref: Ref): boolean => !!rimAt(s, ref);

/** The seam to connect: the two faces selected (apart or not), or the one selected and the rim of another body that lies on it. */
export function connectFaces(s: Scene, selection: readonly Ref[]): { ok: true; faces: ConnectFaces } | { ok: false; why: string } {
  const [a, second] = selection.map((r) => rimAt(s, r)).filter((f): f is Rim => !!f);
  if (!a) return { ok: false, why: "select the two faces to connect" };
  const b = second ?? Object.keys(s.parts).flatMap((r) => { const f = rimAt(s, r as Ref); return f && meets(a, f) ? [f] : []; })[0];
  if (!b) return { ok: false, why: "no other body's face lies on this one: select both faces" };
  if (a.body === b.body) return { ok: false, why: "the two faces must be of two bodies" };
  const meet = a.wall !== null || b.wall !== null || !meets(a, b) ? null : Math.min(a.area, b.area) < 0.9 * Math.max(a.area, b.area) ? "corner" : "end";
  return { ok: true, faces: { differ: Math.min(a.area, b.area) < 0.9 * Math.max(a.area, b.area), refs: [a.ref, b.ref], lay: b.area < a.area ? "b" : "a", meet, long: (a.area < b.area ? a : b).long, a: textOf(a.n, a.d, a.on, a.name), abody: a.body, b: textOf(b.n, b.d, b.on, b.name), bbody: b.body, wall: a.wall !== null && b.wall !== null ? Math.min(a.wall, b.wall) : null, span: Math.min(a.span, b.span), apart: meets(a, b) ? null : { first: a.ref, second: b.ref } } };
}

/** One face alone: its own parts are made, and the face it mates with is picked later. */
export function connectAlone(s: Scene, ref: Ref): ConnectFaces | null {
  const a = rimAt(s, ref);
  return a && { a: textOf(a.n, a.d, a.on, a.name), abody: a.body, b: "", bbody: "", wall: a.wall, span: a.span, long: a.long, meet: null, refs: [a.ref, a.ref], lay: "a", apart: null, alone: true };
}
/** Two faces of different sizes that stand apart: the smaller is put on the larger where the person says, to begin with in its middle. */
export const placing = (f: ConnectFaces): ConnectFaces => (f.apart && f.differ ? { ...f, place: { x: { mode: "c", d: 0 }, y: { mode: "c", d: 0 }, deg: 0 } } : f);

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

/** For faces that stand apart, how far the first is turned to lie best over the second: nothing is moved. */
export function fitted(s: Scene, f: ConnectFaces): ConnectFaces {
  if (!f.apart) return f;
  const [a, b] = [rimAt(s, f.apart.first), rimAt(s, f.apart.second)];
  if (!a?.outer || !b?.outer) return f;
  const [mine, theirs] = a.opening && b.opening ? [a.opening, b.opening] : [a.outer, b.outer];
  const [ca, cb] = [lift(a, figure(mine).middle), lift(b, figure(theirs).middle)];
  const turns = turnsOf(a.n, b.n, 0);
  const placed = mine.map((p) => {
    const q = turns.reduce<number[]>((v, t) => spin(v, t.axis, t.deg), lift(a, p).map((v, i) => v - ca[i]!));
    return flatten(b.n, q.map((v, i) => v + cb[i]!));
  });
  return { ...f, twist: Math.round((twistOnto(placed, theirs) * 180 / Math.PI) * 1e4) / 1e4 + 0 };
}

/** A new connector's sizes, from the thinnest wall of the two rims, or on solid faces from their width. */
export function lipValues(f: ConnectFaces, kind: ConnectKind = kindsFor(f)[0]!): LipValues {
  const c = settings.connect;
  const tenth = (v: number): number => Math.round(v * 10) / 10;
  const sized = (v: number): number => tenth(Math.max(c.minMm, Math.min(c.maxMm, v)));
  const some = (v: number, least = 1): number => Math.max(least, Math.min(20, Math.round(v)));
  const wall = f.wall, peg = sized(wall === null ? f.span / 6 : wall * c.widthOfWall);
  const made = (width: number, height: number, count = 2, snap = 0): LipValues => ({ kind, width, height, gap: c.gapMm, count, snap, flip: false, shape: "round", turn: 0 });
  switch (kind) {
    case "lip": return made(sized(wall! * c.widthOfWall), sized(wall! * c.heightOfWall), 4);
    case "tongue": return made(sized(wall! / 3), sized(wall! * c.heightOfWall), 4);
    case "hook": { // (the arm long enough that it is not strained over 2 % on the way in: 1.5 × thickness × catch / length²)
      const thick = wall === null ? f.span * 0.15 : wall * 0.4, catches = tenth(Math.max(0.2, Math.min(0.5, thick * 0.4)));
      return made(sized(f.long / 8), tenth(Math.max(4, Math.sqrt((1.5 * thick * catches) / 0.02))), wall === null ? 2 : 4, catches);
    }
    case "rail": return made(tenth(f.span / 3), tenth(f.span / 4));
    case "finger": return made(0, 0, some(f.long / (f.span * 1.5), 2) * 2 - 1);
    case "dovetail": return made(0, 0, some(f.long / (f.span * 3)));
    case "mitre": return made(tenth(f.span / 4), 0);
    case "halflap": return made(0, tenth(f.span * 2), 1);
    case "scarf": return made(0, tenth(f.span * 4), 1);
    case "fingerscarf": return made(0, tenth(f.span * 2), some(f.long / f.span, 2));
    default: return made(peg, sized(peg * 1.5), wall === null ? 2 : 4);
  }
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
  const [a, abody, b, bbody] = [String(p.a), String(p.abody), String(p.b ?? ""), String(p.bbody ?? "")];
  const [ra, rb] = [find(a, abody), find(b, bbody)];
  if (!b) {
    const one = ra ? connectAlone(before, ra) : null;
    if (one) return Number(p.make) > 0 ? { ...one, make: Number(p.make) } : one;
  }
  const found = ra && rb ? connectFaces(before, [ra, rb]) : null;
  const kind = String(p.kind ?? "lip"), width = Number(p.width);
  const told = kind === "lip" ? width / settings.connect.widthOfWall : kind === "tongue" ? width * 3 : null;
  return { ...(typeof p.put === "string" && p.put ? { place: placeOfText(p.put), differ: true } : {}), refs: ra && rb ? [ra, rb] : null, lay: p.lay === "b" ? "b" : "a", a, abody, b, bbody, wall: found?.ok ? found.faces.wall : told, span: found?.ok ? found.faces.span : width * 6, long: found?.ok ? found.faces.long : width * 12, meet: found?.ok ? found.faces.meet : ["finger", "dovetail", "mitre"].includes(kind) ? "corner" : ["halflap", "scarf", "fingerscarf"].includes(kind) ? "end" : null, apart: null };
}

/** The thickness a part made to mate needs for this joint: its sockets stop 2 mm short of the back, and never under 5 mm. */
export const mateThickness = (v: LipValues): number => Math.max(5, Math.ceil(v.height + v.gap + 2));
/** The connectors whose parts have places of their own, laid by the person (`connectlayout.ts`). */
export const LAID: readonly ConnectKind[] = ["pegs", "pins", "hook", "rail"];
export const lipCommand = (id: string, f: ConnectFaces, v: LipValues, laid?: { at: string; sized: string; layout: string }): Command => ({
  type: "addStep",
  step: { id, type: "lip", parts: [], params: { a: f.a, abody: f.abody, ...(f.alone ? {} : { b: f.b, bbody: f.bbody }), ...(f.alone && f.make ? { make: f.make } : {}), ...(f.place ? { put: placeText(f.place), lay: f.lay } : f.apart ? { fit: f.twist ?? 0 } : {}), kind: v.kind, ...(v.shape === "hex" ? { shape: v.shape, turn: v.turn ?? 0 } : {}), width: v.width, height: v.height, gap: v.gap, count: v.count, ...(v.snap > 0 && (v.kind === "lip" || v.kind === "tongue" || v.kind === "hook") ? { snap: v.snap } : {}), ...(v.flip ? { flip: 1 } : {}), ...(laid ? { ...laid, lay: f.lay } : {}) } },
});

/** The places of a joint's parts as the Connect window first lays them (its automatic rows); null for a joint with no places, or where none can be laid (the kernel then spaces them). */
export function placesOn(s: Scene, f: ConnectFaces, v: LipValues): { at: string; sized: string; layout: string; count: number } | null {
  const face = LAID.includes(v.kind) && f.refs ? layFace(s, f.refs[f.lay === "b" ? 1 : 0], f.wall !== null) : null;
  if (!face) return null;
  const layout = defaultLayout(face, v.kind, v.count, v.width, f.wall), made = layOut(face, v.kind, layout, v.width);
  return made.ok ? { at: made.value.at, sized: made.value.sized, layout: JSON.stringify(layout), count: Math.min(100, made.value.spots.length) } : null;
}

/** The joints Split part offers: those that go on two solid faces lying on each other, as the pieces of a cut have. */
export const SPLIT_JOINTS = ["pegs", "pins", "hook", "rail"] as const satisfies readonly ConnectKind[];

/**
 * A joint of one kind on every seam between the pieces of a cut (`dec_part_cutter`, `dec_connect_tool`): the same step Connect makes by hand, one to each pair of faces that lie on each other, marked
 * with the cut so that its window can change them all. Null where no two pieces touch face to face.
 */
export function jointsCommand(s: Scene, split: string, kind: ConnectKind): Command | null {
  const step = s.steps.find((x) => x.id === split);
  if (!step) return null;
  const pieces = (body: string): boolean => body === `x_${split}` || body.startsWith(`x_${split}.`) || body === String(step.params.fbody);
  const rims = (Object.keys(s.parts) as Ref[]).flatMap((r) => { const q = rimAt(s, r); return q && pieces(q.body) ? [q] : []; });
  const commands: Command[] = [];
  rims.forEach((a, i) => rims.slice(i + 1).forEach((b) => {
    const found = meets(a, b) ? connectFaces(s, [a.ref, b.ref]) : null;
    if (!found?.ok) return;
    const values = lipValues(found.faces, kind), laid = placesOn(s, found.faces, values);
    const made = lipCommand(formatId("s", s.counter + 1 + commands.length), found.faces, laid ? { ...values, count: laid.count } : values, laid ?? undefined);
    if (made.type === "addStep") commands.push({ ...made, step: { ...made.step, params: { ...made.step.params, cut: String(step.params.cutsketch) } } });
  }));
  return commands.length ? { type: "batch", commands } : null;
}

/** The connector a face is part of, for the icon that stands on it: the step, whether it has its mate, and whether it made it. */
export function connectionAt(s: Scene, ref: Ref): { step: string; alone: boolean; made: boolean } | null {
  const q = s.parts[ref]?.kind === "plane" ? rimAt(s, ref) : null;
  if (!q) return null;
  const same = (text: string | number | undefined, body: string | number | undefined): boolean => {
    if (!text || String(body) !== q.body) return false;
    const f = String(text).split(","), [x, y, z, d] = f.slice(0, 4).map(Number), name = f[7] ?? "";
    return (!!name && name === q.name) || (q.n[0] * x! + q.n[1] * y! + q.n[2] * z! > 0.99999 && Math.abs(q.d - d!) < 1e-3);
  };
  for (const step of [...s.steps].reverse()) {
    if (step.type !== "lip") continue;
    const p = step.params, made = Number(p.make) > 0;
    if (same(p.a, p.abody) || same(p.b, p.bbody) || (made && q.body.startsWith(`x_${step.id}`))) return { step: step.id, alone: !p.b, made };
  }
  return null;
}

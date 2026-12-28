// The Traced trim tool (`dec_traced_trim`): a drag over the surface of a body makes one History step, a cross-section run along that path, raised on the body or cut into it.
import type { Command } from "../operation/commands.ts";
import type { Scene } from "../operation/scene.ts";
import { nextId } from "../operation/scene.ts";
import { onEdge, packPath, packSection, rayHit, sectionOf, SHAPES, height, tracedPath, unpackPath, type Path, type PathPoint, type Profile, type V3 } from "../math/molding.ts";
import { normalAt, type Mesh } from "./cutmesh.ts";
import { surfaceRun } from "./control/cutter.ts";
import { lookup } from "../operation/scene.ts";
import { curvePoints, normalOfPlane, pointOf, segmentOf } from "../operation/part.ts";
import type { Plane } from "../operation/part.ts";
import type { Ref } from "../shared/ref.ts";

export const MOLDING_ID = "tool:molding";
export interface Ray { o: V3; d: V3 }

/** What is read of the model as the kernel answered it. */
interface Answer {
  mesh?: { vertices: ArrayLike<number>; triangles: ArrayLike<number> } | null;
  faces?: readonly { start: number; count: number; body?: number | string; ranges?: unknown }[] | null;
  bodies?: readonly { id: string }[] | null;
}

/** The first corner's place of each triangle, body by body. */
function trianglesByBody(a: Answer): number[][] {
  const out = (a.bodies?.length ? a.bodies : [null]).map((): number[] => []);
  for (const f of a.faces ?? []) {
    const list = out[out.length > 1 ? Number(f.body ?? 0) : 0]!;
    for (const g of (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }]) for (let i = g.start; i < g.start + g.count; i += 3) list.push(i);
  }
  return out;
}

/** The body a ray meets first, and where. */
function struck(a: Answer, ray: Ray): { body: number; among: number[]; at: PathPoint } | null {
  if (!a.mesh) return null;
  let best: { body: number; among: number[]; at: PathPoint } | null = null, near = Infinity;
  for (const [body, among] of trianglesByBody(a).entries()) {
    const at = rayHit(a.mesh, among, ray.o, ray.d);
    const far = at ? Math.hypot(...at.at.map((v, k) => v - ray.o[k]!)) : Infinity;
    if (at && far < near) { near = far; best = { body, among, at }; }
  }
  return best;
}

export const onPart = (a: Answer | null | undefined, ray: Ray): boolean => !!a && !!struck(a, ray);

/** The newest step, when it is a trim. */
const lastTrim = (s: Scene): Scene["steps"][number] | null => { const last = s.steps[s.steps.length - 1]; return last?.type === "molding" ? last : null; };

const round = (v: number): number => { const k = 10 ** Math.floor(Math.log10(v)); return Number((Math.round((v / k) * 2) * (k / 2)).toPrecision(3)); };

const sizeOf = (mesh: NonNullable<Answer["mesh"]>, among: readonly number[]): number => {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const t of among) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) { const v = mesh.vertices[3 * mesh.triangles[t + j]! + k]!; lo[k] = Math.min(lo[k]!, v); hi[k] = Math.max(hi[k]!, v); }
  return Math.hypot(...[0, 1, 2].map((k) => hi[k]! - lo[k]!));
};

/** A section chosen for the trims to come: one of the app's, or a drawn shape with its own size. */
export interface TrimPick { profile: Profile; shape?: string; /** a catalog's or one's own, for the button that says which */ name?: string; width?: number; depth?: number; /** its depth for its width, where it keeps the width there is */ ratio?: number }

/** The face width and thickness stock of each built-in section is sold in, inches (`docs/sources/README.md`; from sellers' listings, sizes only). */
export const INCHES: Record<Exclude<Profile, "own">, [number, number]> = {
  round: [5 / 8, 5 / 16], // half round
  rope: [5 / 8, 5 / 16], // (cut from half round)
  bead: [3 / 4, 1 / 4], // screen bead
  ogee: [11 / 8, 11 / 16], // base cap, WM163
  cove: [3 / 4, 5 / 8], // cove, WM96
  quarter: [3 / 4, 3 / 4], // quarter round
  bevel: [9 / 4, 11 / 16], // casing, as WM366
  steps: [9 / 4, 11 / 16], // casing
  reeds: [5, 11 / 16], // reeded casing
  crown: [37 / 8, 9 / 16], // crown stock
  dentil: [17 / 4, 11 / 16], // dentil moulding
};
const deep = (width: number, profile: string): number => { const at = INCHES[profile as keyof typeof INCHES]; return Number((width * (at ? at[1] / at[0] : 0.35)).toPrecision(3)); };

/** The sections drawn as the app's own: the top of each, across from -1 to 1, up from 0 to 1. */
export const builtIn = (id: Exclude<Profile, "own">): [number, number][] =>
  id === "dentil" ? [[-1, 1], [-0.6, 1], [-0.6, 0.15], [-0.2, 0.15], [-0.2, 1], [0.2, 1], [0.2, 0.15], [0.6, 0.15], [0.6, 1], [1, 1]] // (seen from the side)
    : id === "rope" ? Array.from({ length: 49 }, (_, i): [number, number] => [i / 24 - 1, 0.55 + 0.45 * Math.abs(Math.sin((i * Math.PI) / 12))])
    : SHAPES[id]?.map(([u, h]): [number, number] => [u, h]) ?? Array.from({ length: 33 }, (_, i): [number, number] => [i / 16 - 1, height(id, i / 16 - 1, 0, 1, 1)]);

/** The selected drawn shape (the area inside a closed outline) as a trim's section. Null when the selection is none. */
export function drawnSection(s: Scene, selection: readonly Ref[]): { ok: true; pick: TrimPick } | { ok: false; why: string } | null {
  const face = selection.map((r) => s.parts[r]).find((p) => p?.kind === "face");
  if (face?.kind !== "face") return null;
  const pl = face.plane ? (s.parts[face.plane] as Plane | undefined) : undefined;
  if (!pl) return null;
  const n = normalOfPlane(pl), long = Math.hypot(...pl.u) || 1;
  const x = [pl.u[0] / long, pl.u[1] / long, pl.u[2] / long], y = [n[1] * x[2]! - n[2] * x[1]!, n[2] * x[0]! - n[0] * x[2]!, n[0] * x[1]! - n[1] * x[0]!];
  const flat = (p: V3): [number, number] => [p[0] * x[0]! + p[1] * x[1]! + p[2] * x[2]!, p[0] * y[0]! + p[1] * y[1]! + p[2] * y[2]!];
  const segments: [number[], number[]][] = [], flats: [number[], number[]][] = [];
  for (const ref of face.disk ? [face.disk] : face.loop) {
    const run = linePoints(s, ref)?.map(flat);
    if (!run) return { ok: false, why: "That shape cannot be a trim" };
    for (let i = 0; i + 1 < run.length; i++) segments.push([run[i]!, run[i + 1]!]);
    if (run.length === 2) flats.push([run[0]!, run[1]!]);
  }
  const got = sectionOf(segments, flats);
  return got ? { ok: true, pick: { profile: "own", shape: packSection(got.section), width: Number(got.width.toFixed(3)), depth: Number(got.depth.toFixed(3)) } } : { ok: false, why: "That shape cannot be a trim" };
}

/** The step for a path on a body, as the last trim was set (or as `pick` says), else sized to the body. */
function trimStep(s: Scene, a: Answer, body: number, make: (width: number) => Path | null, pick: TrimPick | null): Made {
  const among = trianglesByBody(a)[body], mesh = a.mesh;
  if (!among?.length || !mesh) return { ok: false, why: "Drag along the surface of a part" };
  const kept = [...s.steps].reverse().find((x) => x.type === "molding")?.params;
  const width = pick?.width ?? Number(kept?.width ?? round(sizeOf(mesh, among) / 16));
  const profile = pick?.profile ?? String(kept?.profile ?? "round"), shape = profile === "own" ? pick?.shape ?? String(kept?.shape ?? "") : "";
  const path = make(width);
  if (!path) return { ok: false, why: "Drag further for a trim" };
  const edge = path.points.filter((q, i) => i > 0 && onEdge(mesh, [0, 1, 2].map((k) => (q.at[k]! + path.points[i - 1]!.at[k]!) / 2) as V3)).length > path.points.length / 4;
  const params = { ...(edge ? { edge: 1 } : {}), ...(kept?.rounded ? { rounded: 1 } : {}), body: a.bodies?.[body]?.id ?? "", path: packPath(path), profile, ...(shape ? { shape } : {}), ...(pick ? (pick.name ? { name: pick.name } : {}) : kept?.name ? { name: String(kept.name) } : {}), mode: String(kept?.mode ?? "add"), width, depth: pick ? pick.depth ?? (pick.ratio ? Number((width * pick.ratio).toPrecision(3)) : deep(width, profile)) : Number(kept?.depth ?? deep(width, profile)), pitch: pick?.width ?? Number(kept?.pitch ?? width), align: Number(kept?.align ?? 0), offset: Number(kept?.offset ?? 0) };
  return { ok: true, command: { type: "addStep", step: { id: nextId(s, "s"), type: "molding", parts: [], params } } };
}
type Made = { ok: true; command: Command } | { ok: false; why: string };

/** The step a drag makes on the body under its start. */
export function moldingCommand(s: Scene, a: Answer, rays: readonly Ray[], pick: TrimPick | null = null): Made {
  const first = rays.map((r) => struck(a, r)).find((h) => !!h);
  if (!first || !a.mesh) return { ok: false, why: "Drag along the surface of a part" };
  const hits = rays.flatMap((r) => { const h = rayHit(a.mesh!, first.among, r.o, r.d); return h ? [h] : []; });
  return trimStep(s, a, first.body, (width) => tracedPath(hits, width), pick);
}

// ---- Along lines: a body's edges, sketch lines, and the lines drawn with the Part cutter's pen ----

const v3 = (p: ArrayLike<number>): V3 => [p[0]!, p[1]!, p[2]!];
const gap = (p: ArrayLike<number>, q: ArrayLike<number>): number => Math.hypot(q[0]! - p[0]!, q[1]! - p[1]!, q[2]! - p[2]!);
/** Ends nearer than this are one place. */
const JOIN = 0.05;

/** The points of a picked line or circle; null for anything else. */
export function linePoints(s: Scene, ref: Ref): V3[] | null {
  const get = lookup(s), p = get(ref);
  if (p?.kind === "line") {
    const run = surfaceRun(s, p)?.pts ?? curvePoints(get, p) ?? segmentOf(get, ref);
    return run && run.length > 1 ? run.map(v3) : null;
  }
  if (p?.kind !== "circle") return null;
  const c = pointOf(get, p.center), pl = p.plane ? (s.parts[p.plane] as Plane | undefined) : undefined;
  if (!c || !pl) return null;
  const n = normalOfPlane(pl), u = Math.hypot(...pl.u) || 1;
  const x = v3([pl.u[0] / u, pl.u[1] / u, pl.u[2] / u]), y: V3 = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]];
  return Array.from({ length: 65 }, (_, i) => { const a = (2 * Math.PI * (i % 64)) / 64; return v3([0, 1, 2].map((k) => c[k]! + p.radius * (Math.cos(a) * x[k]! + Math.sin(a) * y[k]!))); });
}

/** A line's points as a run of path: each straight piece takes the way out of the surface under its middle. Null when it lies on no surface. */
function runOf(mesh: Mesh, line: readonly V3[]): PathPoint[] | null {
  const out: PathPoint[] = [];
  let was: V3 | null = null;
  for (let k = 0; k + 1 < line.length; k++) {
    const p = line[k]!, q = line[k + 1]!, long = gap(p, q);
    if (long < 1e-3) continue;
    const along = (t: number): V3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    const found = normalAt(mesh, along(0.5)) ?? normalAt(mesh, p);
    const n: V3 | null = found ? v3(found) : was;
    if (!n) return null;
    was = n;
    const in_ = Math.min(0.01, long / 4) / long;
    out.push({ at: k === 0 ? p : along(in_), n }, { at: k + 2 === line.length ? q : along(1 - in_), n });
  }
  return out.length > 1 ? out : null;
}

/** Runs that meet end to end joined into as few as they make, a corner at each joint; a closed one goes round anticlockwise, so that its outer side is its right. */
function joined(runs: PathPoint[][]): Path[] {
  const left = runs.map((r) => [...r]), out: Path[] = [];
  const first = (r: PathPoint[]): V3 => r[0]!.at, last = (r: PathPoint[]): V3 => r[r.length - 1]!.at;
  const turned = (r: PathPoint[]): PathPoint[] => [...r].reverse();
  const then = (a: PathPoint[], b: PathPoint[]): PathPoint[] => [...a, { ...b[0]!, corner: true }, ...b.slice(1)];
  while (left.length) {
    let got = left.shift()!;
    for (let i = 0; i < left.length; i++) {
      const r = left[i]!;
      const next = gap(last(got), first(r)) < JOIN ? then(got, r) : gap(last(got), last(r)) < JOIN ? then(got, turned(r)) : gap(first(got), last(r)) < JOIN ? then(r, got) : gap(first(got), first(r)) < JOIN ? then(turned(r), got) : null;
      if (next) { got = next; left.splice(i, 1); i = -1; }
    }
    const closed = got.length > 3 && gap(first(got), last(got)) < JOIN;
    if (closed) {
      const round = got.slice(0, -1), mid = [0, 1, 2].map((k) => round.reduce((t, q) => t + q.at[k]!, 0) / round.length), up = [0, 1, 2].map((k) => round.reduce((t, q) => t + q.n[k]!, 0));
      let turn = 0;
      for (let i = 0; i < round.length; i++) {
        const a = round[i]!.at.map((x, k) => x - mid[k]!), b = round[(i + 1) % round.length]!.at.map((x, k) => x - mid[k]!);
        turn += (a[1]! * b[2]! - a[2]! * b[1]!) * up[0]! + (a[2]! * b[0]! - a[0]! * b[2]!) * up[1]! + (a[0]! * b[1]! - a[1]! * b[0]!) * up[2]!;
      }
      round[0] = { ...round[0]!, corner: true };
      // (the closing run keeps its end, so its tilt stays as it is all the way)
      const whole = [round[0]!, ...got.slice(1)];
      out.push({ points: turn < 0 ? turned(whole) : whole, closed: true });
    } else out.push({ points: got, closed: false });
  }
  return out;
}

/** The body whose box holds these points, else the first. */
function bodyOf(s: Scene, a: Answer, at: readonly V3[]): number {
  for (const p of Object.values(s.parts)) {
    if (p.kind !== "body" || !p.bbox || !p.id) continue;
    if (at.every((q) => [0, 1, 2].every((i) => q[i]! >= p.bbox!.min[i]! - 0.1 && q[i]! <= p.bbox!.max[i]! + 0.1))) return Math.max(0, a.bodies?.findIndex((b) => b.id === p.id) ?? 0);
  }
  return 0;
}

/** The trim along lines (their points): one step for each run they make. With `extend`, lines that meet the ends of the newest trim go on from it. */
export function moldingAlong(s: Scene, a: Answer, lines: readonly V3[][], extend: boolean, pick: TrimPick | null = null): { ok: true; commands: Command[] } | { ok: false; why: string } {
  const mesh = a.mesh as Mesh | null | undefined;
  const runs = mesh ? lines.map((l) => runOf(mesh, l)) : [];
  if (!runs.length || runs.some((r) => !r)) return { ok: false, why: "That line is not on a part" };
  const last = extend ? lastTrim(s) : null, had = last ? unpackPath(String(last.params.path)) : null;
  if (last && had && !had.closed) {
    const paths = joined([had.points, ...(runs as PathPoint[][])]);
    if (paths.length === 1) return { ok: true, commands: [{ type: "setStepParams", id: last.id, params: { path: packPath(paths[0]!) } }] };
  }
  const commands: Command[] = [];
  let scene = s;
  for (const path of joined(runs as PathPoint[][])) {
    const made = trimStep(scene, a, bodyOf(s, a, path.points.map((q) => q.at)), () => path, pick);
    if (!made.ok) return made;
    commands.push(made.command);
    // (the next of them takes the next number)
    if (made.command.type === "addStep") scene = { ...scene, steps: [...scene.steps, made.command.step] };
  }
  return { ok: true, commands };
}

/** What can still be chosen about the newest trim. `side`: which part of it is on its line. */
export function moldingChoice(s: Scene): { profile: Profile; name: string; raised: boolean; side: "middle" | "outer" | "inner" | "left" | "right" | "both" | "one" | "other"; /** how the top goes over an edge, for a trim that wraps one */ crest: "peak" | "round" | null } | null {
  const last = lastTrim(s);
  if (!last) return null;
  const align = Number(last.params.align ?? 0), closed = String(last.params.path).startsWith("o");
  return { name: String(last.params.name ?? ""), crest: last.params.edge && !align ? (last.params.rounded ? "round" : "peak") : null, profile: String(last.params.profile) as Profile, raised: last.params.mode !== "cut", side: last.params.edge ? (!align ? "both" : align > 0 ? "one" : "other") : !align ? "middle" : closed ? (align > 0 ? "outer" : "inner") : align > 0 ? "right" : "left" };
}

/** The newest trim with another section, turned from raised to cut and back, or with another part of it on its line. */
export function moldingChange(s: Scene, what: "mode" | "side" | "crest" | TrimPick): Command | null {
  const last = lastTrim(s);
  if (!last) return null;
  const align = Number(last.params.align ?? 0);
  const params: Record<string, string | number> = typeof what === "object" ? { profile: what.profile, shape: what.shape ?? "", name: what.name ?? "", ...(what.width ? { width: what.width, depth: what.depth!, pitch: what.width } : { depth: what.ratio ? Number((Number(last.params.width) * what.ratio).toPrecision(3)) : deep(Number(last.params.width), what.profile) }) } : what === "crest" ? { rounded: last.params.rounded ? 0 : 1 } : what === "mode" ? { mode: last.params.mode === "cut" ? "add" : "cut" } : what === "side" ? { align: align === 0 ? 1 : align === 1 ? -1 : 0 } : { align: align === 0 ? 1 : align === 1 ? -1 : 0 };
  return { type: "setStepParams", id: last.id, params };
}

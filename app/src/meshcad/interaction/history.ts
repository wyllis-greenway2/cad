// Mesh to CAD (`dec_mesh_to_cad`): a recipe made into the app's own history: sketches on planes of their own and the extrude, revolve and loft steps made of them, in one command (so one Undo).
// Nothing here asks the kernel: the command is run like any other, and the part can be edited after like one drawn by hand.
import type { Ref } from "../../shared/ref.ts";
import { drawnRef, formatId } from "../../shared/ref.ts";
import type { Vec3 } from "../../math/vec.ts";
import type { Part } from "../../operation/part.ts";
import { splineStored } from "../../operation/part.ts";
import { splineAt } from "../../operation/spline.ts";
import type { Scene, Step, Figure } from "../../operation/scene.ts";
import { figureParams } from "../../operation/scene.ts";
import type { Command } from "../../operation/commands.ts";
import { encodeMesh } from "../../interaction/enginefiles.ts";
import type { Recipe, Frame, Loop, Outline, Region, Ring, Cut, V2 } from "./engine.ts";

/** What `commandsOf` answers when the recipe can be made: the one command, and the ids of the steps it adds (or, for `surfaces` with `replace`, of the step it changes). */
export interface Made { command: Command; steps: string[] }
/** The codes `commandsOf` refuses with. */
export type Refused = "empty" | "frame" | "outline" | "sections" | "mesh" | "step";

const isRing = (o: Outline): o is Ring => (o as Ring).r !== undefined;
const fine = (v: readonly number[]): boolean => v.every((x) => Number.isFinite(x));
const dot3 = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
/** A frame that is three unit directions square to each other, right-handed (to a part in a million). */
function frameOk(f: Frame): boolean {
  if (!fine([...f.o, ...f.x, ...f.y, ...f.z])) return false;
  const c: Vec3 = [f.x[1] * f.y[2] - f.x[2] * f.y[1], f.x[2] * f.y[0] - f.x[0] * f.y[2], f.x[0] * f.y[1] - f.x[1] * f.y[0]];
  return [f.x, f.y, f.z].every((a) => Math.abs(dot3(a, a) - 1) < 1e-6) && Math.abs(dot3(f.x, f.y)) < 1e-6 && Math.abs(dot3(c, f.z) - 1) < 1e-6;
}

/** What is being put together: the commands so far, the next number for an id, the steps added. */
interface Work { commands: Command[]; n: number; steps: string[] }
const next = (w: Work, prefix: string): string => formatId(prefix, ++w.n);

/** A sketch plane of its own: `at` is where its 2D origin is, `u` and `v` its two directions; what is drawn at [x, y] is at `at + x u + y v`. Its normal is `u` crossed with `v`. */
interface Sheet { ref: Ref; at: Vec3; u: Vec3; v: Vec3; n: Vec3 }
function sheet(w: Work, at: Vec3, u: Vec3, v: Vec3): Sheet {
  const ref = drawnRef(next(w, "p"));
  w.commands.push({ type: "addPart", part: { ref, kind: "plane", origin: "drawn", plane: null, movable: true, at, u, v } as Part });
  return { ref, at, u, v, n: [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] };
}
const put = (s: Sheet, p: V2): Vec3 => [s.at[0] + s.u[0] * p[0] + s.v[0] * p[1], s.at[1] + s.u[1] * p[0] + s.v[1] * p[1], s.at[2] + s.u[2] * p[0] + s.v[2] * p[1]];
const same = (a: V2, b: V2): boolean => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9;

/**
 * An outline drawn on a sheet; the answer is its sides (what a step names as a figure), or null when it is not a closed outline.
 * A ring is a circle about a centre corner. A loop is corners and the lines between them: a straight side a plain line, an arc a line with `bulge`, a curve a line with `spline`.
 * The bulge goes over as it is: the recipe's is to the left of the way from start to end in the outline's own [x, y], the app's is towards the plane's normal crossed with the chord, and with the sheet's
 * `u` and `v` the outline's x and y that is the same side, whichever way the normal points in space.
 */
function drawOutline(w: Work, s: Sheet, o: Outline): Ref[] | null {
  const base = { origin: "drawn" as const, plane: s.ref, movable: true };
  const id = next(w, "e");
  if (isRing(o)) {
    if (!fine([...o.c, o.r]) || !(o.r > 0)) return null;
    const [centre, circle] = [drawnRef(`${id}.c`), drawnRef(`${id}.k`)];
    w.commands.push({ type: "addPart", part: { ...base, ref: centre, kind: "corner", at: put(s, o.c) } }, { type: "addPart", part: { ...base, ref: circle, kind: "circle", center: centre, radius: o.r } });
    return [circle];
  }
  const sides = o.sides.filter((x, i) => !(x.kind === "line" && same(x.to, i ? o.sides[i - 1]!.to : o.start))); // (a line of no length is no side)
  const n = sides.length;
  if (n < 2 || !fine(o.start) || !same(sides[n - 1]!.to, o.start)) return null;
  const at: V2[] = [o.start, ...sides.slice(0, -1).map((x) => x.to)];
  if (at.some((p) => !fine(p))) return null;
  if (n === 2 && sides.every((x) => x.kind === "line")) return null;
  const corners = at.map((_, i) => drawnRef(`${id}.p${i}`));
  at.forEach((p, i) => w.commands.push({ type: "addPart", part: { ...base, ref: corners[i]!, kind: "corner", at: put(s, p) } }));
  const lines: Ref[] = [];
  for (let i = 0; i < n; i++) {
    const side = sides[i]!, [a, b] = [at[i]!, at[(i + 1) % n]!];
    if (same(a, b)) return null; // (an arc or a curve that comes back to where it began: a ring, not a side)
    const ref = drawnRef(`${id}.s${i}`);
    const line = { ...base, ref, kind: "line" as const, a: corners[i]!, b: corners[(i + 1) % n]! };
    if (side.kind === "arc" && Math.abs(side.bulge) > 1e-9) {
      if (!Number.isFinite(side.bulge)) return null;
      w.commands.push({ type: "addPart", part: { ...line, bulge: side.bulge } });
    } else if (side.kind === "curve" && side.through.length) {
      if (side.through.some((p) => !fine(p))) return null;
      const stored = splineStored([put(s, a), ...side.through.map((p) => put(s, p)), put(s, b)], s.n);
      if (!stored) return null;
      w.commands.push({ type: "addPart", part: { ...line, spline: stored } });
    } else w.commands.push({ type: "addPart", part: line });
    lines.push(ref);
  }
  return lines;
}

/**
 * A closed curve through a ring of points, for a section of a loft: one arc from each point to the next, through the middle of that stretch of the closed smooth curve through all the points (the app's spline,
 * `operation/spline.ts`). Not the app's closed spline (two spline sides): the kernel is given a spline as arcs, as many as its bends need, so two sections came out with different numbers of parts (24 and 28 of
 * ellipses of 24 points) and a loft joins part to part. One arc a stretch is the same number for every section, in the order of the points, which the recipe has matched one to one.
 */
function drawRound(w: Work, s: Sheet, points: readonly V2[]): Ref[] | null {
  const n = points.length;
  if (n < 3 || points.some((p, i) => !fine(p) || same(p, points[(i + 1) % n]!))) return null;
  const base = { origin: "drawn" as const, plane: s.ref, movable: true };
  const id = next(w, "e");
  const P = points.map((p) => put(s, p));
  const corners = P.map((_, i) => drawnRef(`${id}.p${i}`));
  P.forEach((at, i) => w.commands.push({ type: "addPart", part: { ...base, ref: corners[i]!, kind: "corner", at } }));
  return P.map((a, i) => {
    const b = P[(i + 1) % n]!;
    const mid = splineAt([a, b], 0.5, { before: P[(i + n - 1) % n]!, after: P[(i + 2) % n]! });
    const bulge = splineStored([a, mid, b], s.n)![0]![1]; // (how far the middle is out from the chord, to the left, in chords: `Line.bulge`)
    const ref = drawnRef(`${id}.s${i}`);
    w.commands.push({ type: "addPart", part: { ...base, ref, kind: "line", a: corners[i]!, b: corners[(i + 1) % n]!, ...(Math.abs(bulge) > 1e-9 ? { bulge } : {}) } });
    return ref;
  });
}

/** The regions of one sheet as figures: each its outer outline and its holes. */
function drawRegions(w: Work, s: Sheet, regions: readonly Region[]): Figure[] | null {
  const figs: Figure[] = [];
  for (const r of regions) {
    const outer = drawOutline(w, s, r.outer);
    if (!outer) return null;
    const holes: Ref[][] = [];
    for (const h of r.holes) { const hole = drawOutline(w, s, h); if (!hole) return null; holes.push(hole); }
    figs.push({ outer, holes });
  }
  return figs.length ? figs : null;
}
const up = (f: Frame, z: number): Vec3 => [f.o[0] + f.z[0] * z, f.o[1] + f.z[1] * z, f.o[2] + f.z[2] * z];

/** Regions pulled from z0 to z1 of a frame: a sheet at z0 whose normal is the frame's z, and one extrude step of all of them. */
function pull(w: Work, f: Frame, regions: readonly Region[], z0: number, z1: number, mode: "new" | "add" | "cut"): Refused | null {
  if (!frameOk(f) || !fine([z0, z1]) || !(Math.abs(z1 - z0) > 1e-6)) return "frame";
  const figs = drawRegions(w, sheet(w, up(f, z0), f.x, f.y), regions);
  if (!figs) return "outline";
  const id = next(w, "s");
  w.commands.push({ type: "addStep", step: { id, type: "extrude", parts: figs[0]!.outer, params: { depth: Math.round((z1 - z0) * 1e9) / 1e9 /* (0.3 less 0.1 is not 0.2 in a computer: the number shown is the recipe's) */, ...figureParams(figs), mode } } });
  w.steps.push(id);
  return null;
}
function cutAway(w: Work, cuts: readonly Cut[] | undefined): Refused | null {
  for (const c of cuts ?? []) { const bad = pull(w, c.frame, c.regions, c.z0, c.z1, "cut"); if (bad) return bad; }
  return null;
}

/** A turned part: the profile on a sheet through the axis (its x the distance from the axis, its y the height along it), and one revolve step of a full turn about the frame's z. */
function turned(w: Work, f: Frame, profile: Loop): Refused | null {
  if (!frameOk(f)) return "frame";
  const lines = drawOutline(w, sheet(w, f.o, f.x, f.z), profile);
  if (!lines) return "outline";
  const id = next(w, "s");
  w.commands.push({ type: "addStep", step: { id, type: "revolve", parts: lines, params: { angle: 360, advance: 0, ax: f.o[0], ay: f.o[1], az: f.o[2], dx: f.z[0], dy: f.z[1], dz: f.z[2], mode: "new" } } });
  w.steps.push(id);
  return null;
}

/** A skin: each section a closed curve of arcs (`drawRound`) on a sheet of its own across the frame's z, and one loft step through them in order (smooth, the ends flat). */
function skinned(w: Work, f: Frame, sections: readonly { z: number; points: V2[] }[]): Refused | null {
  if (!frameOk(f)) return "frame";
  if (sections.length < 2 || sections.some((s, i) => !Number.isFinite(s.z) || s.points.length !== sections[0]!.points.length || (i > 0 && !(s.z > sections[i - 1]!.z + 1e-6)))) return "sections";
  const figs: Figure[] = [];
  for (const sec of sections) {
    const lines = drawRound(w, sheet(w, up(f, sec.z), f.x, f.y), sec.points);
    if (!lines) return "outline";
    figs.push({ outer: lines, holes: [] });
  }
  const id = next(w, "s");
  w.commands.push({ type: "addStep", step: { id, type: "loft", parts: figs[0]!.outer, params: { ...figureParams(figs), mode: "new" } } });
  w.steps.push(id);
  return null;
}

/**
 * The one command that makes a recipe in the model, and the ids of its steps; or a code for why not.
 * - `revolve`: a sketch plane through the axis, the profile on it, a revolve step; then its cuts.
 * - `prism`: for each slab a sketch plane at its z0 with its regions and holes, and an extrude step to z1: the first a body of its own, the others joined to it; then its cuts.
 * - `loft`: a sketch plane and a closed curve of arcs for each section, and a loft step.
 * - `surfaces`: the cleaned mesh given to Repair mesh's own builder: the import step named by `replace` is changed as that tool changes it, or with none a new import step is added.
 * `replace`: the import step whose mesh this stands in for. It is suppressed in the same command (it stays in the list, its body is not made), so Undo brings the mesh back and so does unsuppressing it.
 * `name`: the name of the body made (the person's words, never the app's).
 */
export function commandsOf(scene: Scene, recipe: Recipe, opts: { name?: string; replace?: string } = {}): Made | { error: Refused } {
  const old: Step | undefined = opts.replace !== undefined ? scene.steps.find((x) => x.id === opts.replace) : undefined;
  if (opts.replace !== undefined && old?.type !== "importMesh") return { error: "step" };
  const w: Work = { commands: [], n: scene.counter, steps: [] };
  if (recipe.kind === "surfaces") {
    if (recipe.triangles.length < 12 || recipe.triangles.length % 3 || recipe.vertices.length % 3 || !fine(recipe.vertices)) return { error: "mesh" };
    const data = encodeMesh({ vertices: Float32Array.from(recipe.vertices), triangles: Uint32Array.from(recipe.triangles) });
    if (old) return { command: { type: "setStepParams", id: old.id, params: { restore: 1, off: "", mesh: 0, data, strict: 1 } }, steps: [old.id] };
    const id = next(w, "s");
    return { command: { type: "addStep", step: { id, type: "importMesh", parts: [], params: { data, name: opts.name ?? "", restore: 1, off: "", strict: 1 } } }, steps: [id] };
  }
  if (old) w.commands.push({ type: "suppressStep", id: old.id, on: true });
  let bad: Refused | null = null;
  if (recipe.kind === "revolve") bad = turned(w, recipe.frame, recipe.profile) ?? cutAway(w, recipe.cuts);
  else if (recipe.kind === "prism") {
    if (!recipe.slabs.length) return { error: "empty" };
    for (const [i, slab] of recipe.slabs.entries()) { bad = pull(w, recipe.frame, slab.regions, slab.z0, slab.z1, i ? "add" : "new"); if (bad) break; }
    bad ??= cutAway(w, recipe.cuts);
  } else bad = skinned(w, recipe.frame, recipe.sections);
  if (bad) return { error: bad };
  if (opts.name) w.commands.push({ type: "rename", id: `x_${w.steps[0]!}`, name: opts.name });
  return { command: { type: "batch", commands: w.commands }, steps: w.steps };
}

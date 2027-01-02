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
import { applyPoint, inverse, type Rigid } from "../../operation/frames.ts";
import { decodeEdge } from "../../operation/edgeref.ts";
import { outlinePoints } from "./engine.ts";
import type { Recipe, Frame, Loop, Outline, Region, Ring, Cut, Sweep, V2 } from "./engine.ts";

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
  let sides = o.sides.filter((x, i) => !(x.kind === "line" && same(x.to, i ? o.sides[i - 1]!.to : o.start))); // (a line of no length is no side)
  const only = sides.length === 1 ? sides[0]! : null;
  if (only?.kind === "curve" && only.through.length >= 3 && same(only.to, o.start)) { // (one closed curve: drawn as its two halves, since a side has two ends)
    const h = only.through.length >> 1;
    sides = [{ kind: "curve", to: only.through[h]!, through: only.through.slice(0, h) }, { kind: "curve", to: only.to, through: only.through.slice(h + 1) }];
  }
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
/** An arc of a section that rises less than this share of its chord is drawn as a line (a ten-thousandth: half a micron on a stretch of 5 mm). The kernel lofts through no section that has an arc
 * "almost straight" in it: the skin of a block, whose sections are rounded rectangles, was refused for the stretches along its straight sides, whose bulge came out as 1e-6 and less. */
const FLAT = 1e-4;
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
    w.commands.push({ type: "addPart", part: { ...base, ref, kind: "line", a: corners[i]!, b: corners[(i + 1) % n]!, ...(Math.abs(bulge) > FLAT ? { bulge } : {}) } });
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
function turned(w: Work, f: Frame, profile: Loop, mode: "new" | "add" = "new"): Refused | null {
  if (!frameOk(f)) return "frame";
  const lines = drawOutline(w, sheet(w, f.o, f.x, f.z), profile);
  if (!lines) return "outline";
  const id = next(w, "s");
  w.commands.push({ type: "addStep", step: { id, type: "revolve", parts: lines, params: { angle: 360, advance: 0, ax: f.o[0], ay: f.o[1], az: f.o[2], dx: f.z[0], dy: f.z[1], dz: f.z[2], mode } } });
  w.steps.push(id);
  return null;
}

/** Pieces swept along a path (`pieces.ts`): the path's lines on a sheet of its own plane, the section on one square to its start, and a sweep step that adds to the part. */
function swept(w: Work, sweeps: readonly Sweep[] | undefined): Refused | null {
  for (const sw of sweeps ?? []) {
    if (!frameOk(sw.path.frame) || !frameOk(sw.section.frame)) return "frame";
    const s = sheet(w, sw.path.frame.o, sw.path.frame.x, sw.path.frame.y), base = { origin: "drawn" as const, plane: s.ref, movable: true }, e = next(w, "e");
    const at: V2[] = [sw.path.start, ...sw.path.sides.map((x) => x.to)];
    if (at.length < 2 || at.some((p) => !fine(p))) return "outline";
    const corners = at.map((_, i) => drawnRef(`${e}.p${i}`)), lines: Ref[] = [];
    at.forEach((p, i) => w.commands.push({ type: "addPart", part: { ...base, ref: corners[i]!, kind: "corner", at: put(s, p) } }));
    for (const [i, side] of sw.path.sides.entries()) {
      if (same(at[i]!, at[i + 1]!)) return "outline";
      const ref = drawnRef(`${e}.s${i}`);
      w.commands.push({ type: "addPart", part: { ...base, ref, kind: "line", a: corners[i]!, b: corners[i + 1]!, ...(side.kind === "arc" && Math.abs(side.bulge) > FLAT ? { bulge: side.bulge } : {}) } });
      lines.push(ref);
    }
    const figs = drawRegions(w, sheet(w, sw.section.frame.o, sw.section.frame.x, sw.section.frame.y), [{ outer: sw.section.outline, holes: [] }]);
    if (!figs) return "outline";
    const id = next(w, "s");
    w.commands.push({ type: "addStep", step: { id, type: "sweep", parts: figs[0]!.outer, params: { ...figureParams(figs), path: lines.join(","), mode: "add" } } });
    w.steps.push(id);
  }
  return null;
}

/** The reach of a section from the middle of its points: the least and the largest distance, and the middle. */
function reachOf(points: readonly V2[]): { c: V2; least: number; most: number } {
  const c: V2 = [points.reduce((a, p) => a + p[0], 0) / points.length, points.reduce((a, p) => a + p[1], 0) / points.length];
  const d = points.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1]));
  return { c, least: Math.min(...d), most: Math.max(...d) };
}
/**
 * The sections with a tip made clean. Where a skin runs out in a point (the pole of a ball, the tip of a drop) its end section is a speck: all its points within a fiftieth of the reach of the largest
 * section, a few hundredths of a millimetre apart and as ragged as they are small (a ball of 50: reach 0.2 to 0.4 mm, points 0.03 mm apart), and the kernel makes no solid through it. Such an end is drawn
 * as a circle of its mean reach about its middle, each point in the direction its fellow of the next section lies from that section's middle (so the skin does not twist), and never smaller than a
 * thousandth of the largest reach. What this moves is less than the speck is wide.
 */
function tidyEnds(sections: readonly { z: number; points: V2[] }[]): readonly { z: number; points: V2[] }[] {
  const reach = sections.map((x) => reachOf(x.points)), most = Math.max(...reach.map((r) => r.most));
  if (!(most > 0)) return sections;
  const out = [...sections];
  for (const [i, j] of [[0, 1], [sections.length - 1, sections.length - 2]] as const) {
    const r = reach[i]!, by = reach[j]!;
    if (i === j || !(r.most < most / 50) || !(by.least > 1e-9)) continue;
    const size = Math.max((r.least + r.most) / 2, most / 1000);
    out[i] = { z: sections[i]!.z, points: sections[j]!.points.map((p): V2 => { const d = Math.hypot(p[0] - by.c[0], p[1] - by.c[1]); return [r.c[0] + ((p[0] - by.c[0]) / d) * size, r.c[1] + ((p[1] - by.c[1]) / d) * size]; }) };
  }
  return out;
}

/** A skin: each section a closed curve of arcs (`drawRound`) on a sheet of its own across the frame's z, and one loft step through them in order (smooth, the ends flat).
 * `maxDegree: 2`: along the sections the skin is of the second degree at most. The kernel's own choice (as high as the sections allow) swings out between sections that are not evenly spaced, and the
 * fitter spaces them closely only where the part changes: measured on the converter's own skins against the recipe as triangles, the volume was off by 122 % (a bottle, 16 sections), 36 % (a plus,
 * 24), 23 % (a mouse, 24), 4 % (a filleted block's scan) and 1.1 % (a bar of soap's scan); with 2 all are within 0.12 %, in a third of the time or less. Still smooth across a section (no crease). */
function skinned(w: Work, f: Frame, sections: readonly { z: number; points: V2[] }[]): Refused | null {
  if (!frameOk(f)) return "frame";
  if (sections.length < 2 || sections.some((s, i) => !Number.isFinite(s.z) || s.points.length !== sections[0]!.points.length || (i > 0 && !(s.z > sections[i - 1]!.z + 1e-6)))) return "sections";
  const figs: Figure[] = [];
  for (const sec of tidyEnds(sections)) {
    const lines = drawRound(w, sheet(w, up(f, sec.z), f.x, f.y), sec.points);
    if (!lines) return "outline";
    figs.push({ outer: lines, holes: [] });
  }
  const id = next(w, "s");
  w.commands.push({ type: "addStep", step: { id, type: "loft", parts: figs[0]!.outer, params: { ...figureParams(figs), maxDegree: 2, mode: "new" } } });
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
 * `stands`: where the body of that import stands against the mesh its step holds (`interaction/meshcadtarget.ts` `meshCadStanding`), when steps after it moved, turned or scaled it. The recipe is of the
 * mesh where the body stands. So the steps that put it there and would be left with nothing to work on (`carried`) are suppressed with the import; and a `surfaces` recipe, which stays in the import
 * step and is moved by those steps again, is taken back by `motion` to where the file had it.
 * `name`: the name of the body made (the person's words, never the app's).
 */
export function commandsOf(scene: Scene, recipe: Recipe, opts: { name?: string; replace?: string; stands?: { motion: Rigid; carried: readonly string[] } } = {}): Made | { error: Refused } {
  const old: Step | undefined = opts.replace !== undefined ? scene.steps.find((x) => x.id === opts.replace) : undefined;
  if (opts.replace !== undefined && old?.type !== "importMesh") return { error: "step" };
  const w: Work = { commands: [], n: scene.counter, steps: [] };
  if (recipe.kind === "surfaces") {
    if (recipe.triangles.length < 12 || recipe.triangles.length % 3 || recipe.vertices.length % 3 || !fine(recipe.vertices)) return { error: "mesh" };
    const vertices = Float32Array.from(recipe.vertices);
    if (old && opts.stands) { const back = inverse(opts.stands.motion); for (let i = 0; i < vertices.length; i += 3) { const p = applyPoint(back, [vertices[i]!, vertices[i + 1]!, vertices[i + 2]!]); vertices[i] = p[0]; vertices[i + 1] = p[1]; vertices[i + 2] = p[2]; } }
    const data = encodeMesh({ vertices, triangles: Uint32Array.from(recipe.triangles) });
    if (old) return { command: { type: "setStepParams", id: old.id, params: { restore: 1, off: "", mesh: 0, data, strict: 1 } }, steps: [old.id] };
    const id = next(w, "s");
    return { command: { type: "addStep", step: { id, type: "importMesh", parts: [], params: { data, name: opts.name ?? "", restore: 1, off: "", strict: 1 } } }, steps: [id] };
  }
  if (old) {
    w.commands.push({ type: "suppressStep", id: old.id, on: true });
    for (const id of opts.stands?.carried ?? []) if (scene.steps.some((x) => x.id === id && !x.suppressed)) w.commands.push({ type: "suppressStep", id, on: true });
  }
  let bad: Refused | null = null;
  if (recipe.kind === "revolve") bad = turned(w, recipe.frame, recipe.profile) ?? swept(w, recipe.sweeps) ?? (recipe.turns ?? []).reduce<Refused | null>((bad, x) => bad ?? turned(w, x.frame, x.profile, "add"), null) ?? cutAway(w, recipe.cuts);
  else if (recipe.kind === "prism") {
    if (!recipe.slabs.length) return { error: "empty" };
    for (const [i, slab] of recipe.slabs.entries()) { bad = pull(w, recipe.frame, slab.regions, slab.z0, slab.z1, i ? "add" : "new"); if (bad) break; }
    bad ??= swept(w, recipe.sweeps) ?? (recipe.turns ?? []).reduce<Refused | null>((b, x) => b ?? turned(w, x.frame, x.profile, "add"), null) ?? cutAway(w, recipe.cuts);
  } else bad = skinned(w, recipe.frame, recipe.sections);
  if (bad) return { error: bad };
  if (opts.name) w.commands.push({ type: "rename", id: `x_${w.steps[0]!}`, name: opts.name });
  return { command: { type: "batch", commands: w.commands }, steps: w.steps };
}

/** The edges where pieces grow out of the body: beside a join and on the surface they grow from (a flat face, or the turned body, its own circles left out). */
function joinEdges(after: Scene, recipe: Extract<Recipe, { kind: "revolve" | "prism" }>): { refs: Ref[]; radius: number } {
  const f = recipe.frame, loop = recipe.kind === "revolve" ? outlinePoints(recipe.profile, 0.02) : [], fillets = [...(recipe.sweeps ?? []), ...(recipe.turns ?? [])].flatMap((x) => (x.fillet ? [x.fillet] : []));
  const about = (p: Vec3): V2 => { const d = [p[0] - f.o[0], p[1] - f.o[1], p[2] - f.o[2]] as const, high = dot3(d, f.z); return [Math.sqrt(Math.max(0, dot3(d, d) - high * high)), high]; };
  const off = (p: V2): number => loop.reduce((best, a, i) => { const b = loop[(i + 1) % loop.length]!, ux = b[0] - a[0], uy = b[1] - a[1], l = ux * ux + uy * uy, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ux + (p[1] - a[1]) * uy) / l)) : 0; return Math.min(best, Math.hypot(p[0] - a[0] - t * ux, p[1] - a[1] - t * uy)); }, Infinity);
  const refs: Ref[] = [];
  for (const part of Object.values(after.parts)) {
    const e = part.kind === "line" && part.origin === "body" ? decodeEdge(part.ref) : null;
    if (!e) continue;
    const points = [e.a, e.mid, e.b], rh = points.map(about);
    const circle = rh.every((q) => Math.abs(q[0] - rh[1]![0]) < 1e-3 && Math.abs(q[1] - rh[1]![1]) < 1e-3), onBody = !circle && rh.every((q) => off(q) <= 0.15);
    const joined = fillets.some((x) => x.joins.some((j) => points.every((p) => Math.hypot(p[0] - j.at[0], p[1] - j.at[1], p[2] - j.at[2]) <= j.reach && (!j.n || Math.abs(dot3([p[0] - j.at[0], p[1] - j.at[1], p[2] - j.at[2]], j.n)) < 0.3)) && (!!j.n || onBody)));
    if (joined) refs.push(part.ref);
  }
  return { refs, radius: Math.min(...fillets.map((x) => x.radius)) };
}

/** The page (or a check) as `buildRecipe` works with it. The kernel answers after the command that asked it, so each step waits: `settled` gives the model once it is made, `failed` when a step of it failed
 * since `buildRecipe` began; null when the person has done something else meanwhile (nothing more is then touched). */
export interface Building {
  run(command: Command): string | null;
  undo(): void;
  settled(): Promise<{ scene: Scene; failed: boolean; /** the kernel refused the command and it is off the history again */ gone?: boolean } | null>;
}

/** What `commandsOf` made, built. Of a body with pieces it is also looked at: a step that failed or a piece left loose is taken back (nothing broken is handed over), and the joins are rounded, in the same
 * command of the history (the edges are only there once the body is made, so it is made, looked at, taken back and made again with the fillet; a radius the kernel cannot make is tried smaller).
 * "made": done. "sharp": done, but no fillet could be made where one was read. `why`: nothing was done, in the words of the kernel or "". */
export async function buildRecipe(made: Made, recipe: Recipe, before: Scene, at: Building): Promise<"made" | "sharp" | { why: string }> {
  const pieces = recipe.kind === "revolve" || recipe.kind === "prism" ? [...(recipe.sweeps ?? []), ...(recipe.turns ?? [])] : [];
  const no = at.run(made.command);
  if (no !== null) return { why: no };
  const first = await at.settled(); // (a kernel that answers later may still refuse: nothing is said to be made before it has answered)
  if (!first) return "made";
  if (first.gone) return { why: "" };
  if (!pieces.length || made.command.type !== "batch") return "made";
  const bodies = (s: Scene): number => Object.values(s.parts).filter((p) => p.kind === "body").length;
  if (first.failed || bodies(first.scene) > bodies(before)) { at.undo(); await at.settled(); return { why: "" }; } // (the import's body goes as the new one comes: one more than before is a piece left loose)
  if (recipe.kind !== "revolve" && recipe.kind !== "prism") return "made";
  if (!pieces.some((x) => x.fillet)) return "made";
  const { refs, radius } = joinEdges(first.scene, recipe);
  if (!refs.length) return "sharp";
  const names = refs.map((r) => { const p = first.scene.parts[r]; return p?.kind === "line" && p.stable ? p.stable : ""; });
  const id = formatId("s", first.scene.counter + 1);
  at.undo();
  if (!(await at.settled())) return "made";
  for (const share of [1, 0.65, 0.4]) {
    const value = Math.max(0.25, Math.round(radius * share * 4) / 4);
    const command: Command = { type: "batch", commands: [...made.command.commands, { type: "addStep", step: { id, type: "edgeMod", parts: refs, params: { mode: "fillet", value, ...(names.some(Boolean) ? { enames: names.join(";") } : {}) } } }] };
    if (at.run(command) !== null) continue;
    const got = await at.settled();
    if (!got) return "made";
    if (got.gone) continue; // (the kernel would not make this fillet: nothing to take back)
    if (!got.failed && bodies(got.scene) <= bodies(before)) return "made";
    at.undo();
    if (!(await at.settled())) return "made";
  }
  const again = at.run(made.command);
  return again === null ? "sharp" : { why: again };
}

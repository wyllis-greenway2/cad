// The Project tool of an open sketch (`dec_feature_project_edges`, `in_2703`, `in_2704`): a body (its outline as seen square-on to the sketch's plane), or faces and edges of a body, brought onto the plane as lines
// and arcs. What kind of lines they become is the person's choice, made on the bar before anything is drawn: construction, reference or real. The tool chooses none of the three for them.
// One answer for the bar's options, the picture of what would be drawn and the commands. Pure: a session and the tool's state in, facts and commands out.
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import type { Scene } from "../operation/scene.ts";
import { nextId } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import { apply } from "../operation/commands.ts";
import type { Part } from "../operation/part.ts";
import { normalOfPlane } from "../operation/part.ts";
import type { ProjectionRecord, ProjectionSource, ProjectedCurve, ProjectedFace, ProjectedEdge } from "../operation/projection.ts";
import { projectionsOf } from "../operation/projection.ts";
import { drawProjection } from "../operation/projectdraw.ts";
import type { Session } from "./session.ts";
import { previewCommand } from "./session.ts";
import { planeForDrawing } from "./tools.ts";
import { outlineText } from "./engine.ts";

/** What the lines of a projection are (`in_2703`: "weather those lines are construction or reference lines or real lines would be a choice"). */
export type ProjectKind = "construction" | "reference" | "real";
/** What of the picks is projected: the outline of the body each pick is of, or the faces and edges picked themselves. */
export type ProjectWhat = "outline" | "picked";
/** The tool while it is open: `kind` is null until the person has chosen one. */
export interface ProjectState { what: ProjectWhat; kind: ProjectKind | null }
export const PROJECT_ID = "tool:project";

/** The words of the tool, in one place. */
export const PROJECT_WORDS = {
  label: "Project",
  needsSketch: "Project works in an open sketch: open a sketch first (a plane or a flat face, then Sketch), then Project",
  ask: "Project: click a body, or faces and edges of a body; choose on the bar what the lines are to be (Construction, Reference or Real), then Enter or the pulsing button (Esc to leave)",
  whyOutline: "click a body, then choose what the lines are to be",
  whyPicked: "click faces and edges, then choose what the lines are to be",
  whatGroup: "Project",
  outline: "Body outline",
  outlineTitle: "The outline of the body each click is on, as it is seen square-on to the sketch's plane (a hole that goes right through is part of it)",
  picked: "Faces and edges",
  pickedTitle: "The edges clicked, and the edges of the faces clicked, as they are seen square-on to the sketch's plane",
  kindGroup: "Lines",
  construction: "Construction",
  constructionTitle: "Construction geometry: dashed lines to lean the drawing on. They are yours to move and constrain, close no profile, are not extruded or exported, and do not follow the body",
  reference: "Reference",
  referenceTitle: "Reference lines: they follow the body when it changes and cannot be moved. They take snaps, constraints and dimensions, and close no profile",
  real: "Real",
  realTitle: "Real lines: an ordinary copy that belongs to the sketch. They close profiles and can be extruded, and do not follow the body",
  chooseKind: "Project: choose on the bar what the lines are to be: Construction, Reference or Real",
  nothing: "Project: click a body, or faces and edges of a body, first",
  notBody: "Project takes a body, or faces and edges of a body: lines of another sketch are not projected yet",
  section: "Project: the face of a cross section is a view, not a face of the body: click the body itself",
  waiting: "Project: the projection is still being worked out: try again in a moment",
} as const;

const mid = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const corner = (scene: Scene, r: Ref): Vec3 | null => { const c = scene.parts[r]; return c?.kind === "corner" ? c.at : null; };
/** The body a part of a body is of: its own, with several; the only one otherwise. */
function bodyOfPart(scene: Scene, p: Part): Extract<Part, { kind: "body" }> | null {
  if (p.kind === "body") return p;
  const own = p.of ? scene.parts[p.of] : undefined;
  if (own?.kind === "body") return own;
  const all = Object.values(scene.parts).filter((q): q is Extract<Part, { kind: "body" }> => q.kind === "body");
  return all.length === 1 ? all[0]! : null;
}
/** A face of the body as the kernel is asked for it: its lasting name where it has one, a point of it (of its mesh: on a flat face, and within the meshing of a round one) and, when it is flat, its normal. */
function faceSource(p: Extract<Part, { kind: "plane" }>): ProjectedFace {
  const m = p.mesh;
  const point: Vec3 = m && m.length >= 9 ? [(m[0]! + m[3]! + m[6]!) / 3, (m[1]! + m[4]! + m[7]!) / 3, (m[2]! + m[5]! + m[8]!) / 3] : p.at;
  const flat = !p.curved && !p.rounded;
  const outline = flat && p.stable ? outlineText(p.mesh, normalOfPlane(p)) : undefined;
  return { ...(p.stable ? { name: p.stable, cuts: p.cuts ?? [], ...(p.beside ? { side: p.beside } : {}) } : {}), point, ...(flat ? { n: normalOfPlane(p) } : {}), ...(outline ? { outline } : {}) };
}
/** An edge of the body likewise: its ends and a point halfway along it. */
function edgeSource(scene: Scene, p: Extract<Part, { kind: "line" }>): ProjectedEdge | null {
  const [a, b] = [corner(scene, p.a), corner(scene, p.b)];
  if (!a || !b) return null;
  return { ...(p.stable ? { name: p.stable, cuts: p.cuts ?? [], stretch: true as const, ...(p.beside ? { beside: p.beside } : {}) } : {}), ...(p.ranked ? { ranked: p.ranked } : {}), a, b, mid: p.mid ?? mid(a, b) };
}

/**
 * What the selection stands for as a thing to project, or why it is nothing (plain words, as the tool says them). `outline`: every pick stands for its body, and one body is projected at a time (each body is a
 * projection of its own, so each follows its own body). `picked`: the faces and edges themselves; a corner or a whole body picked with them is left out.
 */
export function projectSources(scene: Scene, sel: readonly Ref[], what: ProjectWhat): { sources: ProjectionSource[] } | { why: string } {
  const parts = sel.map((r) => scene.parts[r]).filter((p): p is Part => !!p);
  if (!parts.length) return { why: PROJECT_WORDS.nothing };
  if (parts.some((p) => p.origin !== "body")) return { why: PROJECT_WORDS.notBody };
  if (parts.some((p) => (p.kind === "line" && p.cut) || (p.kind === "plane" && (p as { cap?: true }).cap))) return { why: PROJECT_WORDS.section };
  if (what === "outline") {
    const bodies = new Map<string, ProjectionSource>();
    for (const p of parts) {
      const b = bodyOfPart(scene, p);
      if (!b) return { why: PROJECT_WORDS.nothing };
      bodies.set(b.ref, b.id ? { body: b.id } : { whole: true });
    }
    return { sources: [...bodies.values()] };
  }
  const faces: ProjectedFace[] = [], edges: ProjectedEdge[] = [];
  const seen = new Set<Ref>();
  for (const p of parts) {
    if (p.kind === "plane") faces.push(faceSource(p));
    else if (p.kind === "line") {
      const whole = p.piece ? scene.parts[p.piece] : p; // (a chord that stands for part of a curve: the curve)
      if (whole?.kind !== "line" || seen.has(whole.ref)) continue;
      seen.add(whole.ref);
      const e = edgeSource(scene, whole);
      if (e) edges.push(e);
    }
  }
  if (!faces.length && !edges.length) return { why: "Project: click faces or edges of the body, or choose Body outline for all" };
  return { sources: [{ ...(faces.length ? { faces } : {}), ...(edges.length ? { edges } : {}) }] };
}

/** The plane the open sketch draws on (a face of the body is drawn on as a plane of its own, made if it is not there yet), the scene with it, and the command that makes it. */
function drawingPlane(scene: Scene, sketchPlane: Ref): { plane: Ref; scene: Scene; before: Command[] } | null {
  const d = planeForDrawing(scene, sketchPlane);
  if (!d.command) return scene.parts[d.plane]?.kind === "plane" ? { plane: d.plane, scene, before: [] } : null;
  const r = apply(scene, d.command);
  return r.ok ? { plane: d.plane, scene: r.value, before: [d.command] } : null;
}

/** The records of the reference projections the picks would make on the sketch's plane (no curves yet: the kernel's answer fills them), with the command that adds them. */
function projectRecords(scene: Scene, sketchPlane: Ref, sources: readonly ProjectionSource[], sketch?: string): { command: Command; ids: string[]; plane: Ref; before: Command[]; scene: Scene } | null {
  const at = drawingPlane(scene, sketchPlane);
  if (!at || !sources.length) return null;
  let sc = at.scene;
  const commands: Command[] = [...at.before];
  const ids: string[] = [];
  for (const source of sources) {
    const record: ProjectionRecord = { id: nextId(sc, "j"), plane: at.plane, ...(sketch ? { sketch } : {}), ...source, curves: [] };
    const c: Command = { type: "addProjection", record };
    const r = apply(sc, c);
    if (!r.ok) return null;
    sc = r.value;
    commands.push(c);
    ids.push(record.id);
  }
  return { command: commands.length === 1 ? commands[0]! : { type: "batch", commands }, ids, plane: at.plane, before: at.before, scene: at.scene };
}

/** What the kernel sees for the picks, read from the picture of the reference projection they would make: the curves of each, how many are approximations, and why one has nothing. `pending`: the kernel has not answered yet. */
interface ProjectSeen { curves: ProjectedCurve[]; /** the curves of each projection, by its id */ byId: Record<string, ProjectedCurve[]>; approx: number; lost: string[]; pending: boolean }
function projectSeen(session: Session, made: { command: Command; ids: string[] }): ProjectSeen | null {
  const shown = previewCommand(session, made.command);
  if (!shown) return null;
  const recs = projectionsOf(shown.scene).filter((r) => made.ids.includes(r.id));
  const curves = recs.flatMap((r) => (r.lost && !r.curves.length ? [] : r.curves));
  return { curves, byId: Object.fromEntries(recs.map((r) => [r.id, r.curves])), approx: recs.reduce((n, r) => n + (r.approx ?? 0), 0), lost: recs.flatMap((r) => (r.lost ? [r.lost] : [])), pending: !!shown.outcome.kernel?.stale || (!shown.outcome.kernel && !curves.length) };
}

/** The command the tool makes, with what to say after it; or what to say instead (`why`). */
type ProjectMade = { command: Command; said: string | null } | { why: string };
/**
 * Apply: the reference kind adds the records (with the curves the kernel already answered with, so the lines are there at once); the construction and the real kind draw the curves as lines of the sketch, which
 * needs the kernel's answer first.
 */
export function projectCommand(session: Session, scene: Scene, sketchPlane: Ref, sel: readonly Ref[], state: ProjectState, sketch?: string): ProjectMade {
  if (!state.kind) return { why: PROJECT_WORDS.chooseKind };
  const src = projectSources(scene, sel, state.what);
  if ("why" in src) return { why: src.why };
  const made = projectRecords(scene, sketchPlane, src.sources, sketch);
  if (!made) return { why: "Project: the sketch's plane cannot be drawn on" };
  const seen = projectSeen(session, made);
  const approxSaid = (n: number): string | null => (n === 1 ? "Project: 1 curve is drawn through points, which is close to the true curve and not exactly it (the kernel has no exact form for it on this plane)" : n ? `Project: ${n} curves are drawn through points, which is close to the true curve and not exactly it (the kernel has no exact form for them on this plane)` : null);
  if (state.kind === "reference") {
    if (seen && !seen.pending && !seen.curves.length) return { why: `Project: ${seen.lost[0] ?? "nothing of it shows on this plane"}` };
    // (the record is written with the curves the kernel has already answered with, so its lines are there at once and a file that is opened has them before the kernel is asked again)
    const filled = (c: Command): Command => (c.type === "batch" ? { ...c, commands: c.commands.map(filled) } : c.type === "addProjection" && seen?.byId[c.record.id]?.length ? { ...c, record: { ...c.record, curves: seen.byId[c.record.id]! } } : c);
    return { command: filled(made.command), said: approxSaid(seen?.approx ?? 0) };
  }
  if (!seen || seen.pending) return { why: PROJECT_WORDS.waiting };
  if (!seen.curves.length) return { why: `Project: ${seen.lost[0] ?? "nothing of it shows on this plane"}` };
  const drawn = drawProjection(made.scene, made.plane, seen.curves, state.kind === "construction");
  if (!drawn) return { why: "Project: none of the curves can be drawn on this plane" };
  const skippedSaid = drawn.skipped === 1 ? "Project: 1 curve could not be drawn on this plane and was left out" : drawn.skipped ? `Project: ${drawn.skipped} curves could not be drawn on this plane and were left out` : null;
  return { command: made.before.length ? { type: "batch", commands: [...made.before, drawn.command] } : drawn.command, said: skippedSaid ?? approxSaid(seen.approx) };
}

/** The command whose picture shows what the tool would draw while it is set up (the reference projection of the picks: the same curves whichever kind is chosen). Null when there is nothing to show. */
export function projectPreviewCommand(scene: Scene, sketchPlane: Ref, sel: readonly Ref[], state: ProjectState): Command | null {
  const src = projectSources(scene, sel, state.what);
  if ("why" in src) return null;
  return projectRecords(scene, sketchPlane, src.sources)?.command ?? null;
}

// A fillet or chamfer opened again (`in_2138`, `in_2139`): it comes back as the operation it was made by, in the state it was left in (the kind, the size, one distance or two, the sections of a size that changes
// along the edge), on the edges it was made on, as they stood before the step. The step is changed, not made again: what the operation makes replaces its numbers (`Op.roundStep`, `opCommand`).
import { featOfStep } from "./featurerepeat.ts";
import type { Session } from "./session.ts";
import { scene as sceneOf, goToCursor } from "./session.ts";
import type { Op } from "./operations.ts";
import { startOp, asStepNumber } from "./operations.ts";
import { viewAxes } from "./camera.ts";
import type { Camera } from "./camera.ts";
import type { Ref } from "../shared/ref.ts";
import { loopFaceRef, diskFaceRef } from "../operation/loops.ts";
import type { Vec3 } from "../math/vec.ts";
import { cross, normalize, sub } from "../math/vec.ts";
import { units, lengthExactText } from "../shared/units.ts";
import { figuresOf } from "../operation/scene.ts";
import { apply } from "../operation/commands.ts";
import type { Figure } from "../operation/scene.ts";
import { mirrorCentre } from "./mirror.ts";
import { laterMotion, applyPoint, applyDir } from "../operation/frames.ts";
import { bodyOfPart } from "../operation/roundbody.ts";
import { reopenBooleanStep } from "./cut.ts";
import type { CutState } from "./cut.ts";
import { loftGapNumbers } from "./loft.ts";

/** The cursor of the history just before the command that makes a step (what it is made from is there, the step is not), or -1. */
function cursorBefore(s: Session, id: string): number {
  const h = s.history;
  for (let i = 0; i <= h.commands.length; i++) if ((h.snapshots[i] ?? h.base).steps.some((x) => x.id === id)) return Math.max(0, i - 1);
  return -1;
}
/** The operation of a fillet or chamfer step as it was left, or null when its edges cannot be found as they were (then the face is pulled as before). */
export function reopenRound(session: Session, id: string, cam: Camera): Op | null {
  const st = sceneOf(session).steps.find((x) => x.id === id);
  if (!st || st.type !== "edgeMod") return null;
  const at = cursorBefore(session, id);
  if (at < 0) return null;
  const r = startOp(sceneOf(goToCursor(session, at)), st.parts as Ref[], "edge", viewAxes(cam));
  if (!r.ok) return null;
  const p = st.params, value = Number(p.value);
  if (!(value > 0)) return null;
  const mode: "fillet" | "chamfer" = p.mode === "chamfer" ? "chamfer" : "fillet";
  const boxed = (v: unknown): string => (String(v) === "" ? "" : lengthExactText(Number(v))); // (the step keeps millimetres, a box is read in the system in use: as millimetres, 4 was 4 inches)
  let op: Op = { ...r.op, auto: false, roundStep: id, mode, pick: "fillet" /* (not the step's own kind: out is a fillet and in a chamfer whatever the step is, `in_2897`; a chamfer opened again had out make more chamfer, so a round could not be had by pulling out, `in_2907`) */, value: mode === "chamfer" ? -value : value, typed: "", ...(Number(p.even ?? 1) === 0 ? { evenWall: false } : {}) /* (the "Even wall" switch as the step has it, `in_2691` question 15 b) */ };
  if (p.d2 !== undefined && String(p.face ?? "").split(",").length === 7) {
    // two distances: the face the first is measured along is the one the step names
    const faces = r.op.round?.faces ?? [], named = String(p.face), normal = (t: string) => t.split(",").slice(0, 3).map((x) => Math.round(Number(x) * 1e3)).join(",");
    let ix = faces.findIndex((f) => f.spec === named);
    if (ix < 0) ix = faces.findIndex((f) => normal(f.spec) === normal(named)); // (the same face when its point reads a little differently: found by which way it faces)
    op = { ...op, twoDist: true, dfaceIx: ix >= 0 ? ix : 0, endTyped: boxed(p.d2), mode: "chamfer", pick: "chamfer", value: -value };
  } else if (r.op.round?.vary && (p.end !== undefined || p.sizes)) {
    const stops = p.sizes ? String(p.sizes).split("|").map(boxed) : [];
    op = { ...op, variable: true, sections: stops.length + 1, stops, ...(p.end !== undefined ? { endTyped: boxed(p.end) } : {}) };
  }
  return withLaterMotion(session, id, r.op.parts[0], goToCursor(session, at), op);
}
/**
 * The edges of the step as they stand now: they were found in the model before the step, and a body moved or turned after it (`laterMotion`) has its edges, and so its round's arrow, somewhere else. The arrow stood
 * where the body used to be, so on a turned body it was far from the face that was clicked.
 */
function withLaterMotion(session: Session, id: string, edge: Ref | undefined, at: Session, op: Op): Op {
  if (!op.edges?.length || !edge) return op;
  const before = sceneOf(at), now = sceneOf(session), body = bodyOfPart(before, edge);
  const bodyId = body ? (before.parts[body] as { id?: string } | undefined)?.id : undefined;
  const m = laterMotion(now.steps, now.steps.findIndex((x) => x.id === id), (b) => b === bodyId, true, bodyId);
  const still = m.k === 1 && m.shift.every((v) => Math.abs(v) < 1e-9) && m.turn.every((v, k) => Math.abs(v - (k % 4 === 0 ? 1 : 0)) < 1e-9);
  if (still) return op;
  return { ...op, edges: op.edges.map((e) => ({ ...e, mid: applyPoint(m, e.mid), dir: normalize(applyDir(m, e.dir)), ...(e.circle ? { circle: { center: applyPoint(m, e.circle.center), normal: normalize(applyDir(m, e.circle.normal)), radius: e.circle.radius * m.k } } : {}), ...(e.ends ? { ends: [applyPoint(m, e.ends[0]), applyPoint(m, e.ends[1])] as [Vec3, Vec3] } : {}) })) };
}

// (asked for again every frame while the face is selected: kept for the history it was made from)
const kept = new WeakMap<Session["history"], Map<string, Op | null>>();
/** The same, kept: the operation a selected round's face brings up by itself. */
export function roundOpOf(session: Session, id: string, cam: Camera): Op | null {
  let m = kept.get(session.history);
  if (!m) { m = new Map(); kept.set(session.history, m); }
  const key = `${units.system} ${id}`; // (its boxes are written in the number system in use)
  if (!m.has(key)) m.set(key, reopenRound(session, id, cam));
  return m.get(key)!;
}

/**
 * An extrusion opened again (`dec_step_reopen`, `in_2139`): the extrude operation on its figure as it stood before the step, with the depth it has (and the way it went, which a number typed keeps, `in_3017`); what it makes
 * changes the depth of the step and nothing else, so what the step decided when it was made (adding, taking away, a body of its own) and its holes stay. Null for what is not one plain figure (several
 * figures extruded together, a figure made of a body's edges): those are opened by the face as before.
 */
export function reopenExtrude(session: Session, id: string, cam: Camera): Op | null {
  const st = sceneOf(session).steps.find((x) => x.id === id);
  if (!st || st.type !== "extrude" || st.params.also !== undefined || st.params.alsoDepth !== undefined || !st.parts.length) return null;
  const depth = Number(st.params.depth);
  if (!Number.isFinite(depth) || depth === 0) return null;
  if (st.parts.some((r) => !sceneOf(session).parts[r])) return null; // (its sketch was deleted: the figure is in the history only, and an operation on it was dropped at once, leaving the body selected for a number to move, `history-3`; its number is opened in the list)
  const at = cursorBefore(session, id);
  if (at < 0) return null;
  let before = sceneOf(goToCursor(session, at));
  if (!before.parts[st.parts[0]!]) {
    // a figure with sides on the body's edges is drawn again as lines of its own in the very command that makes the step (`dec_body_edge_pieces`), so just before that command those lines are not there yet: the scene before
    // the step is that one with the command's own drawing done and its step not made (`in_2689`, `sw-edit-step-typed-size-wrong`: such an extrusion was not opened as an extrusion but as a pull of its end face, whose
    // number is another measure, and a typed 44 made it 62.995)
    const c = session.history.commands[at];
    const drawn = c?.type === "batch" ? c.commands.filter((x) => x.type === "addPart") : [];
    const made = drawn.length ? apply(before, { type: "batch", commands: drawn }) : null;
    if (!made?.ok) return null;
    before = session.history.derive(made.value);
  }
  const first = before.parts[st.parts[0]!];
  if (!first) return null;
  const face = first.kind === "circle" ? diskFaceRef(first.ref) : loopFaceRef(st.parts as Ref[]);
  if (!before.parts[face]) return null;
  const r = startOp(before, [face], "extrude", viewAxes(cam));
  if (!r.ok || r.op.parts.length !== st.parts.length || r.op.parts.some((q) => !st.parts.includes(q))) return null; // (the figure is the one the step was made of, its sides in any order: the demo's box lists them in the order drawn, so it was opened as a push / pull, where `h*2` was applied as 2, `history-1`)
  return asStepNumber({ ...r.op, auto: false, stepOpen: id, value: depth, typed: "", ...(Number(st.params.both ?? 0) === 1 ? { twoWay: true } : {}) }, id); // (the number shown and typed is the step's own, the way the step goes: a pocket typed deeper stays a pocket, `in_3017`)
}

/**
 * A revolve opened again (`dec_step_reopen`, `in_2139`): the revolve operation on its figure as it stood before the step, turning about the line the step names (the orb stands on it, its first axis along it),
 * with the angle and the spiral (the step keeps the advance of all its turns; the operation has the advance of one turn). What it makes changes those numbers and the line of the step, and nothing else.
 * Null for several figures turned together (a step each) and for a figure that is not the step's own.
 */
export function reopenRevolve(session: Session, id: string, cam: Camera): Op | null {
  const st = sceneOf(session).steps.find((x) => x.id === id);
  if (!st || st.type !== "revolve" || !st.parts.length) return null;
  const p = st.params, angle = Number(p.angle), advance = Number(p.advance ?? 0);
  const at: Vec3 = [Number(p.ax), Number(p.ay), Number(p.az)], d0: Vec3 = [Number(p.dx), Number(p.dy), Number(p.dz)];
  if (!Number.isFinite(angle) || angle === 0 || ![...at, ...d0].every(Number.isFinite) || Math.hypot(...d0) < 1e-9) return null;
  const idx = cursorBefore(session, id);
  if (idx < 0) return null;
  const before = sceneOf(goToCursor(session, idx));
  const first = before.parts[st.parts[0]!];
  if (!first) return null;
  const face = first.kind === "circle" ? diskFaceRef(first.ref) : loopFaceRef(st.parts as Ref[]);
  if (!before.parts[face]) return null;
  const r = startOp(before, [face], "revolve", viewAxes(cam));
  if (!r.ok || (r.op.revFigs?.length ?? 1) !== 1 || r.op.parts.length !== st.parts.length) return null;
  const d = normalize(d0);
  const u = normalize(cross(Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], d));
  const turns = Math.abs(angle) / 360;
  return { ...r.op, auto: false, stepOpen: id, pivot: at, frame: [d, u, cross(d, u)], axis: 0, value: angle, typed: "", ...(Math.abs(advance) > 1e-9 ? { advValue: advance / turns, advTyped: "" } : {}) };
}

/**
 * A move, turn or scale of a whole body opened again (`dec_step_reopen`, `in_2140`): the operation on the body as it stood before the step, with the total the step made (the history is at the step, inserting,
 * as the pencil leaves it). It is live: the first change takes the old step and the sketches it carried (the command beside it) out and makes one again with the total; Esc puts the old command back
 * (`Op.wasCmd`). Null when the step is not the last command made at the cursor, or is not one plain step of a body (several turns typed together, a stretch along axes, a part of a body, a figure).
 */
export function reopenMotion(session: Session, id: string, cam: Camera): Op | null {
  const h = session.history;
  const st = sceneOf(session).steps.find((x) => x.id === id);
  if (!st || (st.type !== "move" && st.type !== "rotate" && st.type !== "scale") || !st.parts.length || h.cursor < 1) return null;
  const was = h.commands[h.cursor - 1]!;
  const inside = was.type === "batch" ? was.commands : [was];
  const own = inside.filter((c) => c.type === "addStep");
  if (own.length !== 1 || own[0]!.type !== "addStep" || own[0]!.step.id !== id) return null;
  const p = st.params;
  if (p.sx !== undefined || p.sy !== undefined || p.sz !== undefined || p.axes !== undefined) return null;
  const before = sceneOf(goToCursor(session, h.cursor - 1));
  const r = startOp(before, st.parts as Ref[], st.type, viewAxes(cam));
  if (!r.ok || r.op.target !== "body" || r.op.parts.length !== st.parts.length) return null;
  const base: Op = { ...r.op, auto: false, stepOpen: id, wasCmd: was, typed: "", made: false };
  const num = (k: string): number | null => (p[k] === undefined ? null : Number(p[k]));
  const at: Vec3 | null = num("px") !== null && num("py") !== null && num("pz") !== null ? [num("px")!, num("py")!, num("pz")!] : null;
  if (st.type === "scale") { const f = Number(p.value); return Number.isFinite(f) && f > 0 ? { ...base, value: f, ...(at ? { pivot: at } : {}) } : null; }
  if (st.type === "move") {
    if (p.vx !== undefined) {
      const v: Vec3 = [Number(p.vx), Number(p.vy), Number(p.vz)], len = Math.hypot(...v);
      if (!(len > 1e-9)) return null;
      const lone = [0, 1, 2].filter((k) => Math.abs(v[k]!) > 1e-9);
      if (lone.length === 1) return { ...base, frame: undefined, axis: lone[0] as 0 | 1 | 2, value: v[lone[0]!]! }; // (along one of the world's axes: its arrow)
      const d = normalize(v), u = normalize(cross(Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], d));
      return { ...base, frame: [d, u, cross(d, u)], axis: 0, value: len };
    }
    const value = Number(p.value);
    return Number.isFinite(value) && value !== 0 ? { ...base, axis: Number(p.axis ?? 0) as 0 | 1 | 2, value } : null;
  }
  const value = Number(p.value);
  if (!Number.isFinite(value) || value === 0) return null;
  const pivot = at ? { pivot: at } : {};
  if (p.dx !== undefined) {
    const d = normalize([Number(p.dx), Number(p.dy), Number(p.dz)]);
    const u = normalize(cross(Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], d));
    return { ...base, ...pivot, frame: [d, u, cross(d, u)], axis: 0, value };
  }
  return { ...base, ...pivot, axis: Number(p.axis ?? 2) as 0 | 1 | 2, value };
}

/** The ref a figure is selected by to start an operation on it (its face), or null when it is not there. */
function figureFace(scene: ReturnType<typeof sceneOf>, f: Figure): Ref | null {
  const first = scene.parts[f.outer[0]!];
  if (!first) return null;
  const ref = first.kind === "circle" ? diskFaceRef(first.ref) : loopFaceRef(f.outer);
  return scene.parts[ref] ? ref : null;
}

/**
 * A hollow opened again (`dec_step_reopen`, `in_2141`): the hollow operation on the body as it stood before the step, with its wall, its mode (open, keep, closed) and the faces named. The step records no body
 * (it hollows the one before it): with several bodies the one is found from the first face named, or for a closed one by the body the step changed. What it makes changes the wall, the mode and the faces of the step.
 */
export function reopenHollow(session: Session, id: string, cam: Camera): Op | null {
  const st = sceneOf(session).steps.find((x) => x.id === id);
  if (!st || st.type !== "hollow") return null;
  const at = cursorBefore(session, id);
  if (at < 0) return null;
  const before = sceneOf(goToCursor(session, at));
  const bodies = Object.values(before.parts).filter((q) => q.kind === "body");
  const thickness = Number(st.params.thickness ?? 0), mode = String(st.params.mode ?? "open"), faces = String(st.params.faces ?? "");
  if (!bodies.length || !Number.isFinite(thickness) || thickness === 0 || (mode !== "closed" && !faces)) return null;
  // (the step records no body: with several, it is the one that has the first face named, else, for a closed one, the only body that is changed by the step)
  let body = bodies.length === 1 ? bodies[0]! : null;
  if (!body && st.params.fbody) body = bodies.find((q) => q.kind === "body" && q.id === String(st.params.fbody)) ?? null; // (a hollow that says its body, `in_2816`)
  // (the body whose box holds the point the step names: the first face named, or the point a closed one was made at)
  const holding = (at: Vec3): typeof bodies => bodies.filter((q) => q.kind === "body" && !!q.bbox && [0, 1, 2].every((i) => at[i]! >= q.bbox!.min[i]! - 1e-3 && at[i]! <= q.bbox!.max[i]! + 1e-3));
  if (!body) {
    const f = faces.split(";")[0]!.split(",").slice(0, 7).map(Number); // (the lasting name, when there is one, is the eighth field)
    const named: Vec3 | null = mode !== "closed" && f.length === 7 && f.every((v) => Number.isFinite(v)) ? [f[4]!, f[5]!, f[6]!] : st.params.px !== undefined ? [Number(st.params.px), Number(st.params.py), Number(st.params.pz)] : null;
    const owners = named && named.every((v) => Number.isFinite(v)) ? holding(named) : [];
    if (owners.length === 1) body = owners[0]!;
  }
  if (!body) return null;
  const r = startOp(before, [body.ref], "hollow", viewAxes(cam));
  if (!r.ok) return null;
  const op: Op = { ...r.op, auto: false, stepOpen: id, value: thickness, typed: "", hollowMode: mode === "closed" ? "closed" : mode === "keep" ? "keep" : "open", openFaces: mode === "closed" ? "" : faces };
  if (mode === "closed") return op;
  const first = faces.split(";")[0]!.split(",").slice(0, 7).map(Number); // (the arrow stands on the first face named, pointing into the body; the lasting name after the numbers is not one of them, `in_3179`)
  if (first.length !== 7 || first.some((v) => !Number.isFinite(v))) return null;
  const spot: Vec3 = [first[4]!, first[5]!, first[6]!];
  // (only curved faces open: no plane says which way is in, so the arrow points at the middle of the body)
  const box = body.kind === "body" ? body.bbox : undefined;
  const into: Vec3 = first[0] || first[1] || first[2] ? [-first[0]!, -first[1]!, -first[2]!] : box ? normalize(sub([(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2], spot)) : [0, 0, -1];
  return { ...op, origin: spot, normal: into };
}

/** A loft opened again: the loft operation on its sketches as they stood before the step, joined as they were (smooth or ruled, split, the start points, the directions). The distances typed between sketches are not offered. */
export function reopenLoft(session: Session, id: string, cam: Camera): Op | null {
  const st = sceneOf(session).steps.find((x) => x.id === id);
  if (!st || st.type !== "loft") return null;
  const at = cursorBefore(session, id);
  if (at < 0) return null;
  const before = sceneOf(goToCursor(session, at));
  const figs = figuresOf(st);
  const faces = figs.map((f) => figureFace(before, f));
  if (faces.some((f) => !f)) return null;
  const r = startOp(before, faces as Ref[], "loft", viewAxes(cam));
  if (!r.ok || r.op.loftFigs?.length !== figs.length) return null;
  const list = (k: string): number[] => (st.params[k] === undefined ? [] : String(st.params[k]).split(",").map(Number));
  const shift = list("shift"), rev = list("rev");
  const op: Op = { ...r.op, auto: false, stepOpen: id, loftRuled: !!st.params.ruled, loftSplit: !!st.params.split, loftShift: figs.map((_, i) => shift[i] ?? 0), loftRev: figs.map((_, i) => !!rev[i]) };
  // the distances typed between the sketches moved them, in commands beside the step (`in_535`): when the step is the last command and has such moves, it comes back as a whole (the command is taken out and made again, as a move's is, `Op.wasCmd`), with the distances as they are now typed in
  const h = session.history, was = h.commands[h.cursor - 1];
  const inside = was ? (was.type === "batch" ? was.commands : [was]) : [];
  const own = inside.filter((c) => c.type === "addStep");
  if (!was || own.length !== 1 || own[0]!.type !== "addStep" || own[0]!.step.id !== id || !inside.some((c) => c.type === "transformFigure")) return op;
  const gaps = loftGapNumbers(sceneOf(session), op).map((g) => lengthExactText(Math.round(g.distance * 1e6) / 1e6));
  return { ...op, wasCmd: was, loftGaps: gaps };
}

/** A sweep opened again: the sweep operation on its shape and path as they stood before the step, placed as it was ("Along the line" or "From the sketch"). */
export function reopenSweep(session: Session, id: string, cam: Camera): Op | null {
  const st = sceneOf(session).steps.find((x) => x.id === id);
  if (!st || st.type !== "sweep") return null;
  const at = cursorBefore(session, id);
  if (at < 0) return null;
  const before = sceneOf(goToCursor(session, at));
  const face = figureFace(before, figuresOf(st)[0]!);
  const path = String(st.params.path ?? "").split(",").filter(Boolean) as Ref[];
  if (!face || !path.length || path.some((q) => !before.parts[q])) return null;
  const r = startOp(before, [face, ...path], "sweep", viewAxes(cam));
  if (!r.ok) return null;
  return { ...r.op, auto: false, stepOpen: id, sweepPlace: st.params.place === "sketch" ? "sketch" : "path" };
}

/**
 * A mirror of a body opened again (`in_2141`; it was opened as a linear repeat): the mirror operation with the plane the step has (the mover put on the plane, its first arrow across it). A mirror of a drawn figure
 * is not a step but a record of copies and is opened as it was.
 */
export function reopenMirror(session: Session, id: string, cam: Camera): Op | null {
  const st = sceneOf(session).steps.find((x) => x.id === id);
  if (!st || st.type !== "pattern" || st.params.mode !== "mirror" || !st.parts.length) return null;
  const at = cursorBefore(session, id);
  if (at < 0) return null;
  const before = sceneOf(goToCursor(session, at));
  const p: Vec3 = [Number(st.params.px), Number(st.params.py), Number(st.params.pz)], n0: Vec3 = [Number(st.params.nx), Number(st.params.ny), Number(st.params.nz)];
  if (![...p, ...n0].every(Number.isFinite) || Math.hypot(...n0) < 1e-9) return null;
  const r = startOp(before, st.parts as Ref[], "mirror", viewAxes(cam));
  if (!r.ok || r.op.target === "plane" || !r.op.mirrorBox) return null;
  const n = normalize(n0), u = normalize(cross(Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], n));
  const c = mirrorCentre(r.op);
  const feat = featOfStep(before, st); // (a mirror of one feature: the bar shows which it is of, and can turn it to the whole body, `dec_feature_feature_repeat`)
  return { ...r.op, auto: false, stepOpen: id, pivot: p, frame: [n, u, cross(n, u)], mirrorAxis: 0, mirrorAt: [c[0], c[1], c[2]], ...(feat ? { feat } : {}) };
}

/** A Subtract or Intersect step as its bubbles had it (`in_2705`, `dec_boolean_cut`): the bodies it works on, which of them it keeps, and where each stood just before the step (one it used up is not in the model after it). */
export function reopenBooleanCut(session: Session, id: string): CutState | null {
  const st = sceneOf(session).steps.find((x) => x.id === id);
  if (!st || st.type !== "combine") return null;
  const at = cursorBefore(session, id);
  return at < 0 ? null : reopenBooleanStep(sceneOf(goToCursor(session, at)), st);
}

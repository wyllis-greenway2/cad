// A fillet or chamfer opened again (`in_2138`, `in_2139`): it comes back as the operation it was made by, in the state it was left in (the kind, the size, one distance or two, the sections of a size that changes
// along the edge), on the edges it was made on, as they stood before the step. The step is changed, not made again: what the operation makes replaces its numbers (`Op.roundStep`, `opCommand`).
import type { Session } from "./session.ts";
import { scene as sceneOf, goToCursor } from "./session.ts";
import type { Op } from "./operations.ts";
import { startOp } from "./operations.ts";
import { viewAxes } from "./camera.ts";
import type { Camera } from "./camera.ts";
import type { Ref } from "../shared/ref.ts";
import { loopFaceRef, diskFaceRef } from "../operation/loops.ts";
import type { Vec3 } from "../math/vec.ts";
import { cross, normalize } from "../math/vec.ts";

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
  let op: Op = { ...r.op, auto: false, roundStep: id, mode, pick: mode, value: mode === "chamfer" ? -value : value, typed: "" };
  if (p.d2 !== undefined && String(p.face ?? "").split(",").length === 7) {
    // two distances: the face the first is measured along is the one the step names
    const faces = r.op.chamfer ?? [], named = String(p.face), normal = (t: string) => t.split(",").slice(0, 3).map((x) => Math.round(Number(x) * 1e3)).join(",");
    let ix = faces.findIndex((f) => f.spec === named);
    if (ix < 0) ix = faces.findIndex((f) => normal(f.spec) === normal(named)); // (the same face when its point reads a little differently: found by which way it faces)
    op = { ...op, twoDist: true, dfaceIx: ix >= 0 ? ix : 0, endTyped: String(p.d2), mode: "chamfer", pick: "chamfer", value: -value };
  } else if (r.op.vary && (p.end !== undefined || p.sizes)) {
    const stops = p.sizes ? String(p.sizes).split("|") : [];
    op = { ...op, variable: true, sections: stops.length + 1, stops, ...(p.end !== undefined ? { endTyped: String(p.end) } : {}) };
  }
  return op;
}

// (asked for again every frame while the face is selected: kept for the history it was made from)
const kept = new WeakMap<Session["history"], Map<string, Op | null>>();
/** The same, kept: the operation a selected round's face brings up by itself. */
export function roundOpOf(session: Session, id: string, cam: Camera): Op | null {
  let m = kept.get(session.history);
  if (!m) { m = new Map(); kept.set(session.history, m); }
  if (!m.has(id)) m.set(id, reopenRound(session, id, cam));
  return m.get(id)!;
}

/**
 * An extrusion opened again (`dec_step_reopen`, `in_2139`): the extrude operation on its figure as it stood before the step, with the depth it has (and the way it went, a negative depth); what it makes
 * changes the depth of the step and nothing else, so what the step decided when it was made (adding, taking away, a body of its own) and its holes stay. Null for what is not one plain figure (several
 * figures extruded together, a figure made of a body's edges): those are opened by the face as before.
 */
export function reopenExtrude(session: Session, id: string, cam: Camera): Op | null {
  const st = sceneOf(session).steps.find((x) => x.id === id);
  if (!st || st.type !== "extrude" || st.params.also !== undefined || st.params.alsoDepth !== undefined || !st.parts.length) return null;
  const depth = Number(st.params.depth);
  if (!Number.isFinite(depth) || depth === 0) return null;
  const at = cursorBefore(session, id);
  if (at < 0) return null;
  const before = sceneOf(goToCursor(session, at));
  const first = before.parts[st.parts[0]!];
  if (!first) return null;
  const face = first.kind === "circle" ? diskFaceRef(first.ref) : loopFaceRef(st.parts as Ref[]);
  if (!before.parts[face]) return null;
  const r = startOp(before, [face], "extrude", viewAxes(cam));
  if (!r.ok || r.op.parts.length !== st.parts.length || r.op.parts.some((q, i) => q !== st.parts[i])) return null; // (the figure is the one the step was made of)
  return { ...r.op, auto: false, stepOpen: id, value: depth, typed: "" };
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

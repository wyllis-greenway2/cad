// A fillet or chamfer opened again (`in_2138`, `in_2139`): it comes back as the operation it was made by, in the state it was left in (the kind, the size, one distance or two, the sections of a size that changes
// along the edge), on the edges it was made on, as they stood before the step. The step is changed, not made again: what the operation makes replaces its numbers (`Op.roundStep`, `opCommand`).
import type { Session } from "./session.ts";
import { scene as sceneOf, goToCursor } from "./session.ts";
import type { Op } from "./operations.ts";
import { startOp } from "./operations.ts";
import { viewAxes } from "./camera.ts";
import type { Camera } from "./camera.ts";
import type { Ref } from "../shared/ref.ts";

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
    const ix = (r.op.chamfer ?? []).findIndex((f) => f.spec === String(p.face));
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

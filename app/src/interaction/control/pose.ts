// An oriented mover stays as oriented while its part is selected (`in_439`): where the orb stands (kept as how far it is from the middle of the object, so it goes with the object when that moves) and the
// axes it was turned to. The move and the turn are two tools that each start their own operation: both take the pose from here, so the swapper between them does not lose it.
import type { Vec3 } from "../../math/vec.ts";
import { add, sub } from "../../math/vec.ts";
import { scene as sceneOf, selection as selectionOf } from "../session.ts";
import { moveCentre, moveOffset } from "../gizmo.ts";
import type { Op } from "../operations.ts";
import { measuredAt } from "../operations.ts";
import type { AppState } from "./state.ts";
import { liveRepeat } from "../pattern.ts";

const moves = (op: Op | null): op is Op => !!op && (op.kind === "move" || op.kind === "rotate") && (op.target === "body" || op.target === "plane");
const selectionKey = (s: AppState): string => selectionOf(s.session).join("|");

/** The pose of the operation's mover remembered for the selection (nothing when it is as it begins: no place of its own and no turned axes). */
export function storePose(s: AppState): AppState {
  const op = s.op;
  if (!moves(op)) return s;
  const c = moveCentre(sceneOf(s.session), op);
  if (!op.pivot && !op.frame) return { ...s, moverPose: null };
  // (where the orb stands is the pivot and how far the move has taken it since the operation began: the pivot alone is where it began, `in_2143`; stored without that, the orb jumped by the move when the pose was put back)
  const at: Vec3 | null = op.pivot ? (op.kind === "move" ? add(op.pivot, moveOffset(sceneOf(s.session), op)) : op.pivot) : null;
  const offset: Vec3 = at && c ? sub(at, c) : [0, 0, 0];
  return { ...s, moverPose: { key: selectionKey(s), offset, ...(op.frame ? { frame: op.frame } : {}) } };
}
/** The operation with the remembered pose, if it is for this selection and the operation has none of its own. */
export function withPose(s: AppState, op0: Op | null): Op | null {
  const op = measuredAt(sceneOf(s.session), op0, s.grab); // (a pulled face's number is what is behind the spot that was clicked, `in_2045`)
  const p = s.moverPose;
  if (!op || !moves(op) || !p || p.key !== selectionKey(s) || op.frame) return op; // (a turn begins with the middle of the body as its pivot: that is not a place of its own)
  const c = moveCentre(sceneOf(s.session), op);
  const turned = p.frame ? { frame: p.frame } : {};
  const moved = Math.hypot(...p.offset) > 1e-9 && c ? { pivot: add(c, p.offset) } : {};
  return { ...op, ...moved, ...turned };
}
/** The orient mode applied (the check, Enter, a right click, the sphere clicked again): the mover keeps its place and axes, and the mode is left; the selection is not touched. */
export function orientApply(s: AppState): AppState {
  return { ...storePose(s), moverSphere: false, moverWas: null };
}

/** The operations that have the mover's orb, and so its orient mode (`in_440`): the tools that move or turn, the revolve, the mirror and the two repeats; and the scale of a body, whose orb is the point that stays still (`in_2705` point 8, `scalepoint.ts`: it is placed, never turned). */
export const hasOrb = (k: Op["kind"]): boolean => k === "move" || k === "rotate" || k === "revolve" || k === "mirror" || k === "linear" || k === "circular" || k === "scale";
/** The operation whose mover is oriented: the one open, or the repeat that is being set up (read as it is now: a circular repeat's pivot is where its point is). */
export function moverOp(s: AppState): Op | null {
  const o = s.op ?? (s.repeat ? liveRepeat(sceneOf(s.session), s.repeat) : null);
  return o && hasOrb(o.kind) ? o : null;
}
/** The operation with the mover's place and axes changed: into the operation that is open, else into the repeat (only those: the repeat's numbers stay its own). */
export function putMover(s: AppState, op: Op): AppState {
  if (s.op || !s.repeat) return { ...s, op };
  const { frame, frameKept, pivot, axis } = op;
  const { frame: _f, frameKept: _k, ...rest } = s.repeat.op;
  return { ...s, repeat: { ...s.repeat, op: { ...rest, ...(frame ? { frame } : {}), ...(frameKept ? { frameKept } : {}), ...(s.repeat.op.kind === "circular" ? {} : { pivot }), axis } } };
}

// What the guide knows of a fillet or chamfer being pulled (`in_2897`): the arrow stays up after a drag, so the state alone cannot say which ways it was pulled; this keeps it from the op each picture.
// A round is a fillet when its number is above nothing and a chamfer when below (`handles.ts`); a pull counts when it is more than a twitch. The record is cleared when no round is open. Pure: a record and the open operation in, a record out.
import type { Op } from "../operations.ts";

export interface RimSeen { fillet: boolean; chamfer: boolean }
export const NONE: RimSeen = { fillet: false, chamfer: false };
/** the least pull (mm) that counts as pulled that way */
export const RIM_MIN = 0.5;
export function rimSet(r: RimSeen, op: Pick<Op, "kind" | "value"> | null | undefined): RimSeen {
  if (!op || op.kind !== "edge") return r === NONE || (!r.fillet && !r.chamfer) ? r : NONE;
  const v = op.value ?? 0;
  if (v >= RIM_MIN && !r.fillet) return { ...r, fillet: true };
  if (v <= -RIM_MIN && !r.chamfer) return { ...r, chamfer: true };
  return r;
}

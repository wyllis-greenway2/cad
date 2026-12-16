// What the guide knows of a fillet or chamfer being pulled (`in_2897`): the arrow stays up after a drag, so the state alone cannot say which ways it was pulled; this keeps it from the op each picture.
// A round is a fillet when its number is above nothing and a chamfer when below (`handles.ts`); a pull counts when it is more than a twitch. Each drag's end already makes the step (an edge round is live, `isLive`), so the steps cannot tell the ways apart: the open round's number can. The record is kept when the round is closed (the next edge may be the other way) and cleared by `learn.ts` when the course is set up again. Pure: a record and the open operation in, a record out.
import type { Op } from "../operations.ts";

export interface RimSeen { fillet: boolean; chamfer: boolean }
export const NONE: RimSeen = { fillet: false, chamfer: false };
/** the least pull (mm) that counts as pulled that way */
export const RIM_MIN = 0.5;
export function rimSet(r: RimSeen, op: Pick<Op, "kind" | "value" | "mode"> | null | undefined, base: number | null = null): RimSeen {
  if (!op || op.kind !== "edge") return r;
  const v = op.value ?? 0,
    by = base === null ? 0 : v - base; // (how far the arrow is pulled from where this drag took it: in on a round that is open already shrinks it before it turns into a chamfer, `in_2853`, and is a pull in all the same, `in_2902`)
  let o = r;
  const kind = op.mode ?? (v < 0 ? "chamfer" : "fillet"); // (the kind the round is now, as the drag sets it: its number may be kept positive or negative, so both are read, `in_2905`)
  if (Math.abs(v) >= RIM_MIN && kind === "chamfer" && !o.chamfer) o = { ...o, chamfer: true };
  if (Math.abs(v) >= RIM_MIN && kind === "fillet" && !o.fillet) o = { ...o, fillet: true };
  if ((v >= RIM_MIN || by >= RIM_MIN) && !o.fillet) o = { ...o, fillet: true };
  if ((v <= -RIM_MIN || by <= -RIM_MIN) && !o.chamfer) o = { ...o, chamfer: true };
  return o;
}

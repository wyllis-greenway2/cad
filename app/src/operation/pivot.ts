// A body that just turns (`dec_mechanism_motion`, `in_941`): a joint between a body and the world, an axis and nothing else, with no partner body and no mate. It is what makes any body playable: the body turns about the axis through `point` with
// direction `dir`; the pose is not kept in the model (as with every motion), the pivot is. The axis is set from a round face of the body (its axis) or from the orb mover's pivot and axes. One pivot to a body, named by the body's id. Pure: scenes in, scenes out.
import type { Result } from "../shared/result.ts";
import { ok, err } from "../shared/result.ts";
import type { Vec3 } from "../math/vec.ts";
import { normalize, add, sub, scale, dot } from "../math/vec.ts";
import { roundOf } from "./part.ts";
import { lookup } from "./scene.ts";
import { laterMotion, applyPoint, applyDir, madeAt } from "./frames.ts";
import type { Scene } from "./scene.ts";

/** `body`: the body's id (`Part` body `id`, kept through the history); the body turns about the line through `point` along `dir`. */
export interface Pivot { body: string; point: Vec3; dir: Vec3; /** where it goes back to (degrees from where it is drawn) when a body that pushes lets it, as a spring would; none: it stays where it was pushed (`dec_contact_push`, `in_1020`) */ rest?: number; /** the last step when it was set: the body's moves and turns after it carry the axis */ after?: string; /** the lasting name of the round face the axis was taken from */ face?: string }
/**
 * The axis where it is now: carried by the moves and turns of the body made since it was set, and, taken from a round face that still has its name on the body, on that face's axis (the hole was moved by its
 * sketch). The record keeps the axis as it was set.
 */
function pivotNow(s: Scene, p: Pivot): Pivot {
  if (p.after === undefined) return p;
  const i = s.steps.findIndex((st) => st.id === p.after), made = madeAt(p.after);
  const later = p.after === "" ? s.steps : i >= 0 ? s.steps.slice(i + 1) : s.steps.filter((st) => made !== null && (madeAt(st.id) ?? -1) > made);
  const rigid = laterMotion(later, -1, (id) => id === p.body, true, p.body);
  let [point, dir] = [applyPoint(rigid, p.point), applyDir(rigid, p.dir)];
  if (p.face) {
    const bodies = Object.values(s.parts).filter((q) => q.kind === "body" && !!q.id);
    const face = Object.values(s.parts).find((q) => q.kind === "plane" && q.origin === "body" && (q.stable === p.face || !!q.stableAlso?.includes(p.face!)) && (q.of ? (s.parts[q.of] as { id?: string } | undefined)?.id === p.body : bodies.length === 1));
    const round = face ? roundOf(lookup(s), face.ref) : null;
    if (round?.normal) {
      const d = normalize(round.normal), along = dot(sub(point, round.center), d);
      [point, dir] = [add(round.center, scale(d, along)), dot(d, dir) < 0 ? scale(d, -1) : d];
    }
  }
  return { ...p, point, dir };
}
const stored = (s: Scene): readonly Pivot[] => s.pivots ?? [];
const pivotsOf = (s: Scene): readonly Pivot[] => stored(s).map((p) => pivotNow(s, p));
// (a body is also known by the step that makes it, `x_` + the step: a project file is replayed before the kernel has made its bodies, and a pivot in it must not be refused for that)
const hasBody = (s: Scene, id: string): boolean => Object.values(s.parts).some((p) => p.kind === "body" && p.id === id) || s.steps.some((st) => id === `x_${st.id}`);

/** A pivot for a body, replacing the one it had. */
export function setPivot(s: Scene, body: string, point: Vec3, dir: Vec3, rest?: number | null, face?: string): Result<Scene> {
  if (!hasBody(s, body)) return err(`body ${body} does not exist`);
  const l = Math.hypot(dir[0], dir[1], dir[2]);
  if (!(l > 1e-9) || !point.every(Number.isFinite)) return err("the pivot needs a point and a direction");
  if (rest !== undefined && rest !== null && !Number.isFinite(rest)) return err("the rest needs a number");
  const had = pivotsOf(s).find((q) => q.body === body);
  const keep = rest === undefined ? had?.rest : rest ?? undefined; // (not given: what it had; null: none)
  const same = had && Math.hypot(...sub(had.point, point)) < 1e-6 && Math.hypot(...sub(had.dir, normalize(dir))) < 1e-6; // (set again where it is, as for its rest: it stays tied to the face it was)
  const from = face ?? (same ? had.face : undefined);
  const p: Pivot = { body, point: [...point] as unknown as Vec3, dir: normalize(dir), ...(keep !== undefined ? { rest: keep } : {}), after: s.steps[s.steps.length - 1]?.id ?? "", ...(from ? { face: from } : {}) };
  return ok({ ...s, pivots: [...stored(s).filter((q) => q.body !== body), p] });
}
export function deletePivot(s: Scene, body: string): Result<Scene> {
  if (!stored(s).some((q) => q.body === body)) return err(`body ${body} has no pivot`);
  const left = stored(s).filter((q) => q.body !== body);
  const { pivots: _p, ...rest } = s;
  return ok(left.length ? { ...rest, pivots: left } : rest);
}
/** The pivot of a body (by its place in the scene), if it has one. */
export function pivotOfBody(s: Scene, ref: string): Pivot | undefined {
  const b = s.parts[ref as never];
  return b?.kind === "body" && b.id ? pivotsOf(s).find((q) => q.body === b.id) : undefined;
}
export { pivotsOf };

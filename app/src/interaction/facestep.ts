// A face or an edge of a body finds the step that made it (`dec_feature_face_to_step`, `in_2703`): the other direction of a History row lighting what its step is about (`partsOfStep`, `in_2007`). Pure: the scene
// and a part in, the step out. The step a face belongs to is told the way a pull of the face tells it (`faceEdit`, `dec_face_edit_by_step`); nothing here changes what is selected or what Delete acts on.
import type { Ref } from "../shared/ref.ts";
import type { Scene } from "../operation/scene.ts";
import { figureRefs } from "../operation/scene.ts";
import { facesOfEdge } from "../operation/roundcaps.ts";
import { faceEdit } from "./faceedit.ts";
import { stepOfBody } from "./panels.ts";

/** `by`: "part" when the step is the one that made this very face or edge; "body" when that cannot be told and the step is the one that made the body it is on (an imported body, a face no step owns up to). */
export interface MadeBy { step: string; by: "part" | "body" }

const memo = new WeakMap<Scene, Map<Ref, MadeBy | null>>();

/** The step that made the body a face or an edge is on, from the body's name (`x_<step>`), if that step is in the history. */
function bodyStep(scene: Scene, ref: Ref): string | null {
  const p = scene.parts[ref] as { of?: Ref } | undefined;
  const b = p?.of ? (scene.parts[p.of] as { kind?: string; id?: unknown } | undefined) : undefined;
  const id = b?.kind === "body" && typeof b.id === "string" ? stepOfBody(b.id) : null;
  return id !== null && scene.steps.some((x) => x.id === id) ? id : null;
}
/** The step that made this face of a body, as far as the face says so: the end of an extrusion or of a pull, a fillet or chamfer, the side of an extruded figure, the wall of an extruded circle. */
function faceStep(scene: Scene, ref: Ref): string | null {
  const e = faceEdit(scene, ref);
  if (!e) return null;
  if (e.kind === "depth" || e.kind === "stepDepth" || e.kind === "edgeSize") return scene.steps.some((x) => x.id === e.step) ? e.step : null;
  const extrusions = scene.steps.filter((st) => st.type === "extrude");
  if (e.kind === "side") {
    const corners = new Set<Ref>(e.corners);
    return extrusions.find((st) => figureRefs(st).some((r) => { const l = scene.parts[r]; return l?.kind === "line" && corners.has(l.a) && corners.has(l.b); }))?.id ?? null;
  }
  // the wall of a circle, or of an arc a circle was cut into: the extrusion whose figure has that circle (or an arc about its centre)
  const circle = scene.parts[e.circle];
  const centre = circle?.kind === "circle" ? circle.center : circle?.kind === "line" ? circle.center : undefined;
  return extrusions.find((st) => figureRefs(st).some((r) => { if (r === e.circle) return true; const a = scene.parts[r]; return !!centre && a?.kind === "line" && !!a.derived && a.center === centre; }))?.id ?? null;
}
/**
 * The step that made a face or an edge of a body, or null for anything else (a body, what is drawn, a plane of the world). An edge is made when the later of the faces it lies between is made, so it is the later
 * of their steps in the order of the history; where the faces do not say (a round edge, a face no step owns up to) it is the step that made the body.
 */
export function stepOfPart(scene: Scene, ref: Ref): MadeBy | null {
  let seen = memo.get(scene);
  if (!seen) { seen = new Map(); memo.set(scene, seen); }
  const had = seen.get(ref);
  if (had !== undefined) return had;
  const p = scene.parts[ref];
  let out: MadeBy | null = null;
  if (p && p.origin === "body" && (p.kind === "plane" || p.kind === "line")) {
    const order = (id: string): number => scene.steps.findIndex((x) => x.id === id);
    const own = p.kind === "plane" ? faceStep(scene, ref) : facesOfEdge(scene, ref).map((f) => faceStep(scene, f.ref)).filter((x): x is string => x !== null).sort((a, b) => order(b) - order(a))[0] ?? null;
    const body = own === null ? bodyStep(scene, ref) : null;
    out = own !== null ? { step: own, by: "part" } : body !== null ? { step: body, by: "body" } : null;
  }
  seen.set(ref, out);
  return out;
}
/** The step to light for what is selected: only when the selection is one face or one edge of a body (`dec_feature_face_to_step`: "selecting one face or edge"). */
export const stepOfSelection = (scene: Scene, selection: readonly Ref[]): MadeBy | null => (selection.length === 1 ? stepOfPart(scene, selection[0]!) : null);

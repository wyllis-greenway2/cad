// A face or an edge of a body finds the step that made it (`dec_feature_face_to_step`, `in_2703`): the other direction of a History row lighting what its step is about (`partsOfStep`, `in_2007`). Pure: the scene
// and a part in, the step out. The step a face belongs to is told the way a pull of the face tells it (`faceEdit`, `dec_face_edit_by_step`); nothing here changes what is selected or what Delete acts on.
import type { Ref } from "../shared/ref.ts";
import type { Scene } from "../operation/scene.ts";
import { figureRefs } from "../operation/scene.ts";
import type { Vec3 } from "../math/vec.ts";
import { dot } from "../math/vec.ts";
import { normalOfPlane, pointOf } from "../operation/part.ts";
import { facesOfEdge, roundNeighbour } from "../operation/roundcaps.ts";
import { bodyOfPart } from "../operation/roundbody.ts";
import { faceEdit } from "./faceedit.ts";
import { stepOfBody } from "./panels.ts";

/** `by`: "part" when the step is the one that made this very face or edge; "body" when that cannot be told and the step is the one that made the body it is on (an imported body, a face no step owns up to). */
export interface MadeBy { step: string; by: "part" | "body" }

const memo = new WeakMap<Scene, Map<Ref, MadeBy | null>>();

/**
 * The step that made the body a face or an edge is on, from the body's name (`x_<step>`), if that step is in the history. The body is found as everywhere else (`bodyOfPart`): a part of one of several bodies says
 * which, and in a model of one body, where a face carries no `of` (`compiler/body.ts`), it is the only body there is.
 */
function bodyStep(scene: Scene, ref: Ref): string | null {
  const own = bodyOfPart(scene, ref);
  const b = own ? (scene.parts[own] as { kind?: string; id?: unknown } | undefined) : undefined;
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
  if (e.kind === "solidSize") return e.step;
  const circle = scene.parts[e.circle];
  const centre = circle?.kind === "circle" ? circle.center : circle?.kind === "line" ? circle.center : undefined;
  return extrusions.find((st) => figureRefs(st).some((r) => { if (r === e.circle) return true; const a = scene.parts[r]; return !!centre && a?.kind === "line" && !!a.derived && a.center === centre; }))?.id ?? null;
}
const hasVertex = (m: readonly number[], p: Vec3): boolean => { for (let i = 0; i + 2 < m.length; i += 3) if (Math.abs(m[i]! - p[0]) < 1e-3 && Math.abs(m[i + 1]! - p[1]) < 1e-3 && Math.abs(m[i + 2]! - p[2]) < 1e-3) return true; return false; };
/**
 * The step that made a straight edge, when both faces it lies between are known and each says its step: the later of the two in the order of the history (an edge is there once the later of its faces is). Null
 * whenever that cannot be told for certain, and the caller then names the body's step instead of crediting the wrong one:
 * - a flat face counts as a neighbour only if it is of the edge's own body, has both ends of the edge among the corners of its triangles, and (where the kernel says what lies beside the edge, `sides`) faces the way
 *   one of the flat sides does. `facesOfEdge` alone is a test of lying in the plane and inside the face's box, over every body;
 * - where the kernel says a side is not flat (a fillet's face, a cylinder's wall), that round face is found (`roundNeighbour`) and its step counts too, so the edge a fillet leaves along a flat face is the fillet's,
 *   not the extrusion's;
 * - without the kernel's word on the sides, only two flat faces will do.
 */
function edgeStep(scene: Scene, ref: Ref): string | null {
  const l = scene.parts[ref];
  if (l?.kind !== "line" || l.circle || l.mid) return null;
  const get = (r: Ref) => scene.parts[r];
  const a = pointOf(get, l.a), b = pointOf(get, l.b);
  if (!a || !b) return null;
  const sides = l.sides;
  if (sides && sides.length !== 2) return null;
  const own = bodyOfPart(scene, ref);
  const flats = facesOfEdge(scene, ref).filter((f) => (!own || bodyOfPart(scene, f.ref) === own) && !!f.mesh && hasVertex(f.mesh, a) && hasVertex(f.mesh, b) && (!sides || sides.some((x) => x.plane && Math.abs(dot(x.n, normalOfPlane(f))) > 1 - 1e-4)));
  const wanted = sides ? sides.filter((x) => x.plane).length : 2;
  if (flats.length !== wanted) return null;
  const faces: Ref[] = flats.map((f) => f.ref);
  if (wanted === 1) { const round = roundNeighbour(scene, ref); if (!round) return null; faces.push(round.face.ref); }
  if (faces.length !== 2) return null; // (two round faces beside it, or a face found twice: not told)
  const steps = faces.map((f) => faceStep(scene, f));
  if (steps.some((x) => x === null)) return null;
  const order = (id: string): number => scene.steps.findIndex((x) => x.id === id);
  return (steps as string[]).sort((x, y) => order(y) - order(x))[0] ?? null;
}
/**
 * The step that made a face or an edge of a body, or null for anything else (a body, what is drawn, a plane of the world). An edge is made when the later of the faces it lies between is made, so it is the later
 * of their steps in the order of the history (`edgeStep`); where that is not told for certain (a round edge, a face no step owns up to, a neighbour that cannot be found) it is the step that made the body.
 */
export function stepOfPart(scene: Scene, ref: Ref): MadeBy | null {
  let seen = memo.get(scene);
  if (!seen) { seen = new Map(); memo.set(scene, seen); }
  const had = seen.get(ref);
  if (had !== undefined) return had;
  const p = scene.parts[ref];
  let out: MadeBy | null = null;
  if (p && p.origin === "body" && (p.kind === "plane" || p.kind === "line")) {
    const own = p.kind === "plane" ? faceStep(scene, ref) : edgeStep(scene, ref);
    const body = own === null ? bodyStep(scene, ref) : null;
    out = own !== null ? { step: own, by: "part" } : body !== null ? { step: body, by: "body" } : null;
  }
  seen.set(ref, out);
  return out;
}
/** The step to light for what is selected: only when the selection is one face or one edge of a body (`dec_feature_face_to_step`: "selecting one face or edge"). */
export const stepOfSelection = (scene: Scene, selection: readonly Ref[]): MadeBy | null => (selection.length === 1 ? stepOfPart(scene, selection[0]!) : null);

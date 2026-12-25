// For tests that sketch on a face of the body: the plane made on the face, as the drawing tools make it (`planeForDrawing`). A face's own name is refused as a sketch plane.
import { run, scene } from "../src/interaction/session.ts";
import type { Session } from "../src/interaction/session.ts";
import { planeForDrawing } from "../src/interaction/tools.ts";
import type { Ref } from "../src/shared/ref.ts";

export function onFace(s: Session, face: Ref): { s: Session; plane: Ref } {
  const on = planeForDrawing(scene(s), face);
  return { s: on.command ? run(s, on.command) : s, plane: on.plane };
}

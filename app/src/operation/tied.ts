// What a plane takes along when it is moved or turned: the planes made from it (`Plane.from`) and what is drawn on them. One place for the rule, read by the Move of a sketch plane, the Offset plane
// and the move of a cross section plane (`placePlane`), so a sketch on a plane goes where its plane goes whichever of them moves it (`in_2210`, `in_2214`, `in_2393`, `in_2704`).
import type { Ref } from "../shared/ref.ts";
import type { Part } from "./part.ts";
import type { Scene } from "./scene.ts";

/** Everything drawn on a plane: the parts that move with it when the plane is moved (`in_2210`). */
export function planeFigure(scene: Scene, plane: Ref): Ref[] {
  return Object.values(scene.parts).filter((p) => p.origin === "drawn" && p.plane === plane && (p.kind === "corner" || p.kind === "circle" || p.kind === "line")).map((p) => p.ref);
}
/** The planes made from this one, and from those in turn (`Plane.from`): the offsets of a plane (`in_2214`) and the plane a sketch on a cross section plane is drawn on (`in_2704`). */
export function derivedPlanes(scene: Scene, plane: Ref): Ref[] {
  const out: Ref[] = [];
  for (let again = true; again;) {
    again = false;
    for (const p of Object.values(scene.parts)) if (p.kind === "plane" && p.origin === "drawn" && p.from && (p.from === plane || out.includes(p.from)) && !out.includes(p.ref)) { out.push(p.ref); again = true; }
  }
  return out;
}
/** The plane and the planes made from it, with everything drawn on them: what a whole sketch plane takes along. */
export function planeWithDerived(scene: Scene, plane: Ref): { planes: Ref[]; figure: Ref[] } {
  const base = [plane, ...derivedPlanes(scene, plane)];
  // a body made only from sketches on these planes is remade where they go, so the planes drawn on its faces (and their sketches) go with them (`in_2393`)
  const made = new Set(scene.steps.filter((st) => st.parts.length && st.parts.every((r) => { const q = scene.parts[r]; return !!q && "plane" in q && !!q.plane && base.includes(q.plane as Ref); })).map((st) => `x_${st.id}`));
  const onFaces = Object.values(scene.parts).filter((p): p is Extract<Part, { kind: "plane" }> => p.kind === "plane" && p.origin === "drawn" && !!p.onBody && !!p.body && made.has(p.body) && !base.includes(p.ref)).map((p) => p.ref);
  const planes = [...base, ...onFaces];
  return { planes, figure: planes.flatMap((r) => planeFigure(scene, r)) };
}

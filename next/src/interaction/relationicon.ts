// The icon of a relation, by the name `ui/icons.ts` draws it under. One table, for the marks, the offers and the tool ring.
import type { Relation } from "../engine/sketch/solver.ts";

const ICON: Partial<Record<Relation, string>> = {
  on: "onLine",
  length: "dimension",
  distance: "dimension",
  pointLineDistance: "dimension",
  horizontalDistance: "dimension",
  verticalDistance: "dimension",
  radius: "radius",
  angle: "angle",
  fixed: "lock",
};
/** the icon of a relation; level and upright between two points (two parts) are dashed, a line itself level or upright (one part) is solid (`in_1669`) */
export const iconOf = (r: Relation, parts?: readonly string[]): string =>
  (r === "horizontal" || r === "vertical") && parts?.length === 2 ? `${r}Points` : (ICON[r] ?? r);

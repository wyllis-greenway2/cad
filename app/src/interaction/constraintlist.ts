// The constraints and mates the ring always lists (`in_666`, `in_975`, `dec_ui_unification`): one flat list of the things a person means (Horizontal, Parallel, Tangent, Dimension...), each once, whatever it is made of underneath. An entry stands for
// several of what the relations table and the mates know (Parallel is the relation of two lines, the mate of two flat faces and of two axes); the one the selection fits is the one made. An entry that nothing fits is dimmed and says what to select.
// Pure.
import type { Action } from "./actions.ts";

export interface ConstraintEntry {
  /** the id the ring and `runAction` use */ id: string;
  /** one or two words */ label: string;
  /** the name of its icon */ icon: string;
  /** the ids of the actions (`actionsFor`) it stands for, the first that is enabled for the selection is the one made */ of: readonly string[];
  /** what to select, said when it is pressed with nothing that fits ("select two lines..." is waited for, `in_830`) */ what: string;
}

export const CONSTRAINT_ENTRIES: readonly ConstraintEntry[] = [
  { id: "c:horizontal", label: "Horizontal", icon: "horizontal", of: ["horizontal", "sameHeight", "mate:horizontal"], what: "a line, two points, or a face or an axis of a body" },
  { id: "c:vertical", label: "Vertical", icon: "vertical", of: ["vertical", "sameAcross", "mate:vertical"], what: "a line, two points, or a face or an axis of a body" },
  { id: "c:parallel", label: "Parallel", icon: "parallel", of: ["parallel", "mate:parallel", "mate:parallelAxes"], what: "two lines, two faces or axes of two bodies, or a face and a world plane" },
  { id: "c:perpendicular", label: "Perpendicular", icon: "perpendicular", of: ["perpendicular", "mate:perpendicular", "mate:perpendicularAxes", "mate:axisToFace"], what: "two lines, two faces or axes of two bodies, or a face and a world plane" },
  { id: "c:angle", label: "Angle", icon: "angle", of: ["angle", "arcAngle", "mate:angle", "mate:angleAxes"], what: "two lines or an arc, or two faces or axes of two bodies" },
  { id: "c:coincident", label: "Coincident", icon: "coincident", of: ["coincident", "onLine", "onCircle", "mate:flush", "mate:level", "mate:pointOnPoint", "mate:pointOnLine", "mate:pointOnPlane", "mate:lineInPlane"], what: "two points, a point and a line or a circle, two flat faces of two bodies, a flat face and a world plane, or a corner or a straight edge of a body and a part of another" }, // (a point on a line or a circle is Coincident, as in other CAD programs; flush and level are the two ways two flat faces meet, `in_2110`, `in_2113`)
  { id: "c:collinear", label: "Collinear", icon: "collinear", of: ["collinear", "mate:lineOnLine"], what: "two straight lines, or two straight edges of two bodies" }, // (Parallel and one end On the other line, `in_2116`)
  { id: "c:tangent", label: "Tangent", icon: "tangent", of: ["tangent", "mate:tangent"], what: "two lines, two circles, a line and a circle, or a round face, a ball or a cone of a body and a flat or round face of another (or a world plane)" },
  { id: "c:concentric", label: "Concentric", icon: "concentric", of: ["concentric", "mate:coaxial", "mate:centred"], what: "two circles, two round faces of two bodies, or two flat faces of two bodies (or one and a plane of the world) to centre one over the other" }, // (the locks of the alignments of corners, edges and faces are in the entry a person would look under, `dec_body_alignment` stage 4, `inv_suggested_is_in_ring`: a corner or an edge ON something is Coincident, edges in one line Collinear, a face centred over another Concentric)
  { id: "c:equal", label: "Equal", icon: "equalLength", of: ["equalLength", "equalRadius"], what: "two lines or two circles" },
  { id: "c:dimension", label: "Dimension", icon: "distance", of: ["diameter", "radius", "length", "distance"], what: "a line, a circle or an arc, or two things to measure between" },
  { id: "c:midpoint", label: "Midpoint", icon: "midpoint", of: ["midpoint"], what: "a point and a straight line" },
  { id: "c:symmetric", label: "Symmetric", icon: "symmetric", of: ["symmetric"], what: "two points and the straight line to mirror them in" },
  { id: "c:fixed", label: "Fix", icon: "fixed", of: ["fixed"], what: "a point" },
];

/** The action an entry makes for the actions the selection has: the first of those it stands for that is enabled, or null. */
export function resolveEntry(entry: ConstraintEntry, actions: readonly Action[]): Action | null {
  for (const id of entry.of) { const a = actions.find((x) => x.id === id && x.group === "relation" && x.enabled); if (a) return a; }
  return null;
}

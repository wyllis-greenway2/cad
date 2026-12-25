// What the UI layer may use. The UI sits directly above the interaction layer (`inv_layer_adjacency`), so everything it needs from below comes through here.
export type { Scene } from "../operation/scene.ts";
export type { Ref } from "../shared/ref.ts";
export type { Vec3 } from "../math/vec.ts";
export type { Command } from "../operation/commands.ts";
export { outlineOf, normalOfPlane } from "../operation/part.ts";
export type { Plane } from "../operation/part.ts";
export { lookup, nextId } from "../operation/scene.ts";
export { drawRectangle } from "../operation/build.ts";
export { settings } from "../shared/settings.ts";
export type { Grid } from "./grid.ts";
export type { ToolpathView } from "./toolpathview.ts";
export { consumed } from "../operation/ownership.ts";
export { splineWorld } from "../operation/part.ts";
export { ringPoints } from "../math/ring.ts";
export { faceEdges } from "./offsetbody.ts";
export { edgeCentre, sketchOfEdge } from "../operation/edgesource.ts";

export type { SplitPanel, SplitPlanes } from "./splitscreen.ts";
export type { StandIn } from "./standin.ts";
export { STANDIN_MS, standInWords } from "./standin.ts";

// the guide that teaches a new person the app (`dec_learn_guide`): the lessons' types and the ways of working, for the tag and the card that ui/guide.ts draws
export type { Demo, Button, Env, KeyPress, WorldAnim } from "./guide/lessons.ts";
export { ENVS } from "./guide/lessons.ts";
export { sketchIdOf } from "../operation/ownership.ts";
export { isConstruction } from "../operation/part.ts";
export { SHEET_SIZES, INK_TEXT_DEFAULT, POINTS } from "../operation/drawing.ts";
export type { DrawingDefaults } from "../operation/drawing.ts";
export { normalize, sub, add, scale, dot, cross } from "../math/vec.ts";

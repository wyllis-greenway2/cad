// What undo and redo keep: the drawings, the recipe and the planes that lie on faces, together, so one step back undoes all of them at once.
import type { SketchParams } from "../engine/sketch/sketchstep.ts";
import type { Step } from "../engine/steps/steps.ts";
import type { Source } from "../interaction/operations.ts";
import type { Frame } from "../view/planes.ts";

export interface App {
  sketches: Record<string, SketchParams>;
  steps: readonly Step[];
  faces: ReadonlyMap<string, { frame: Frame; source: Source }>;
}

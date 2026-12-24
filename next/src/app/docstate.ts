// What undo and redo keep: the drawings, the recipe, the planes that lie on faces and the clearances, together, so one step back undoes all of them at once.
import type { SketchParams } from "../engine/sketch/sketchstep.ts";
import type { Clearances } from "../interaction/clearance.ts";
import type { Step } from "../engine/steps/steps.ts";
import type { Source } from "../interaction/operations.ts";
import type { Frame } from "../view/planes.ts";

export interface App {
  sketches: Record<string, SketchParams>;
  steps: readonly Step[];
  faces: ReadonlyMap<string, { frame: Frame; source: Source }>;
  /** absent: none (a page check restores without them) */ clearances?: Clearances;
}

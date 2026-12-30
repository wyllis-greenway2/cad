// What a change is called when a message has to say which one it was (`in_335`): "that push / pull", "that move of a body", "that mate". Pure: the scene before the change and the command.
import { isCutSketch } from "../operation/sketchnames.ts";
import type { Scene } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import type { Ref } from "../shared/ref.ts";
import { bodyLabel } from "./panels.ts";

const STEP: Record<string, string> = { extrude: "that extrusion", pushPull: "that push / pull of a face", hollow: "that hollowing", split: "that split", lip: "that connector", combine: "that combining of bodies", delete: "that delete", move: "that move of a body", rotate: "that turn of a body", scale: "that scaling", edgeMod: "that fillet or chamfer", carve: "that carving", sculpt: "that sculpting", pattern: "that repeat" };

/** " of Body 2" for a face or body that a step works on, else nothing. */
const ofBody = (scene: Scene, parts: readonly Ref[]): string => {
  const p = parts[0] ? scene.parts[parts[0]] : undefined;
  const body = p?.kind === "body" ? p.ref : p?.kind === "plane" && p.origin === "body" ? p.of : undefined;
  return body && scene.parts[body]?.kind === "body" ? ` of ${bodyLabel(scene, body)}` : "";
};

export function changeWords(scene: Scene, c: Command): string {
  switch (c.type) {
    case "batch": {
      const real = c.commands.filter((x) => x.type !== "removeRelation");
      if (real.some((x) => x.type === "addRelation" && x.relation.kind === "mate")) return "that mate";
      const first = real[0];
      return first ? changeWords(scene, first) : "that change";
    }
    case "addStep": return `${STEP[c.step.type] ?? "that step"}${ofBody(scene, c.step.parts)}`;
    case "setStepParams": { const st = scene.steps.find((x) => x.id === c.id); return st ? `${st.type === "extrude" ? "that change to an extrusion" : STEP[st.type] ?? "that change to a step"}${ofBody(scene, st.parts)}` : "that change"; }
    case "suppressStep": return c.on ? "that suppressing of a step" : "that unsuppressing of a step";
    case "moveSteps": return "that move of a step in the History list";
    case "stretch": return "that scale";
    case "placePlane": return "that move of the plane";
    case "hideBodies": return "that hiding of a body";
    case "colorBodies": return "that colouring of a body";
    case "paintBody": return "that painting of a body"; // i18n:ok experimental paint tool
    case "glassBodies": return "that glass of a body";
    case "glossBodies": return "that finish of a body";
    case "addSplit": return "that new split";
    case "setSplit": case "updateSplit": return "that change to a split";
    case "addDrawing": return "that new drawing";
    case "setDrawing": return "that change to a drawing";
    case "shareBlock": return "that change of a linked field of the title block";
    case "linkBlock": return "that linking or unlinking of a field of the title block";
    case "deleteDrawing": return "that delete of a drawing";
    case "moveDrawing": return "that change of the order of the sheets";
    case "keepChoice": return "that keeping of a choice";
    case "sketchEyes": return Object.keys(c.set).every(isCutSketch) ? "that showing or hiding of a cut" : "that showing or hiding of a sketch";
    case "movePart": return "that move of a point of a drawing";
    case "setFits": return "that change of the surface clearances";
    case "renameParameter": return "that renaming of a parameter";
    case "setRadius": return "that change of a radius";
    case "setSpline": return "that change of a curve";
    case "setConstruction": return c.on ? "that change to construction lines" : "that change back from construction lines";
    case "addProjection": return "that projection";
    case "deleteProjection": return "that delete of a projection";
    case "addText": return "that text";
    case "setText": return "that change of a text";
    case "deleteText": return "that delete of a text";
    case "setRelationValue": return "that change of a number";
    case "linkRelation": return "that tie of a dimension to a parameter";
    case "deletePart": case "deleteParts": return "that delete";
    case "addRelation": return c.relation.kind === "mate" ? "that mate" : "that constraint";
    default: return "that change";
  }
}

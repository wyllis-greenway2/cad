// The one place the interaction layer asks the engine through (`dec_refactor_old_app` item 6, `in_1904`): compiling a model into bodies, what came out, the names of bodies and their edges, solving a sketch,
// and the kernel as a type. No other file of `interaction/` imports from `compiler/` for these (`tools/check_layers.py` holds it), so work on the engine's names, numbers and retries meets the layer here.
// Nothing is added or changed on the way through: the names are the compiler's own.
export { BODY_OBJECT, decodeEdge } from "../compiler/body.ts";
export { compile, compileTimings, LEAVES_NO_BODY, graphOf, outcomeOfScene, registerOutcome, frozenFigures, saidOf, GEAR_ADRIFT } from "../compiler/compile.ts";
export { ZERO_WALL } from "../compiler/touching.ts";
export type { CompileOutcome } from "../compiler/compile.ts";
export type { ExportQuality, Kernel, KernelGraph, KernelResult, StepSchema } from "../compiler/kernel/adapter.ts";
export { ghostsOf } from "../compiler/kernel/pieces.ts";
export { TURNED_BACK, sameSide } from "../compiler/kernel/splitfaces.mjs";
export { outlineText, flatten } from "../compiler/kernel/faceoutline.mjs";
export { spin, turnsOf, placeOn, placeText, placeOfText } from "../compiler/kernel/facefit.mjs";
export type { PlaceSpec } from "../compiler/kernel/facefit.mjs";
export type { Ghost } from "../compiler/kernel/pieces.ts";
export { solveScene, sketchFreedom } from "../compiler/solve.ts";

// The one door from this folder's interaction layer into its compiler (as `interaction/engine.ts` is for the app, `tools/check_layers.py`).
export type * from "../compiler/types.ts";
export { isRing, DEFAULT_KNOBS, NOTES } from "../compiler/types.ts";
export { videoPlan, type Placing } from "../compiler/video.ts";
export { outlinePoints } from "../compiler/tessellate.ts";
export { prepared } from "../compiler/prepare.ts";
export type { Prepared } from "../compiler/prepare.ts";

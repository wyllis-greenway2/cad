// THE TWO CONTEXTS OF THE APP (`dec_contexts`, `in_2717`): the app is in the **model** (the 3D world: bodies, sketches, the History of steps) or in a **drawing** (the sheets made from the model). A thing the app does
// says where it is for: `"model"`, `"drawing"` or `"both"`. Anything new declares it where it is added (a row of the ⋯ list, a key, a window, a format of the Export), and what is not for the context in which the
// person is stays in its place and is dimmed with the reason (`in_661`: the rows are always all there), not left out.
export type Context = "model" | "drawing";
export type Where = Context | "both";
export const inContext = (where: Where, context: Context): boolean => where === "both" || where === context;
/** What a dimmed thing says when it is for the other context. */
export const otherContext = (where: Where): string => (where === "drawing" ? "this is for a drawing: open one with Drawings in the ⋯ list" : "this is for the 3D model: choose 3D modeling in the ⋯ list");

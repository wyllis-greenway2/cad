// THE KEYS ON A DRAWING'S SHEET (`dec_drawings`, `in_2739`): keys are one system on a sheet as in the model. A key is found in the same keymap (Settings, Keyboard); this file says, for each action of that
// list, what it comes to while a drawing is open: one of the sheet's own (Undo, Measure, Delete, the sheet's ring), a command run as its ring item or its row of the ⋯ list is, or, for an action of the 3D
// model, the words that say so (never a silent press, as a dimmed item of the model's ring says why when its key is pressed, `in_2705`). And which windows over a sheet have the keys to themselves.
// Pure: no DOM. The page (`main.ts`, `drawingKeys`) does what this gives.
import { KEY_ACTIONS } from "./preferences.ts";
import { otherContext } from "./context.ts";

/**
 * Every action of the Keyboard list that ACTS on a sheet, and what it does there (the AI's reading of each row, for the owner, `in_2739`). An action that is not here is the 3D model's: its key on a sheet says
 * so in the bar and does nothing. The four of Game mode are in neither: flying is asked only while game mode is on, which a sheet never is, so their keys are not seen here at all (D is Dimension).
 */
export const ON_SHEET: Record<string, string> = {
  undo: "the last change is undone, of the drawing or of the model under it",
  redo: "the change undone is made again",
  delete: "the dimension, the note or the view selected is taken away",
  cancel: "a dimension or a note half set is put away, then the selection",
  dimension: "Measure, the sheet's dimension tool, on or off",
  save: "Save…: what a drawing is made into (PDF, SVG, DXF) or the project",
  open: "Browse files…: a project file can be opened; a model file says to leave the drawing first",
  projects: "Open…: the list of the projects kept here",
  backupAll: "every project kept here saved as one file",
  drawings: "3D modeling: the way back to the model",
  projectNew: "a new project, as the row of the list under Open…",
  projectRename: "a name for the project open, as the row of the list under Open…",
  settings: "the Settings page (the Keyboard list is a part of it)",
  clearCache: "the kept answers of the kernel are forgotten, as the row of the list under Settings",
  ring: "the sheet's ring, where the pointer is",
  fitAll: "the whole sheet is fitted in the window",
  sheetNote: "Note, the sheet's note tool, on or off",
  sheetViews: "the Add views window",
  sheetScaleFit: "all the views fitted to the sheet",
  sheetScaleTool: "the Scale tool, in hand or put away",
  sheetScaleNext: "the view selected gets the next scale of the ring",
  sheetHidden: "the hidden lines of the views shown or hidden",
  sheetNew: "another drawing, as New drawing of the Drawings window",
};
/** What a key comes to on a sheet. `own`: one of the sheet's own doings; `run`: a command run as its ring item or its row is (`main.ts`, `runFromKey`); `say`: it is for the 3D model, and this is said. */
export type SheetKeyPlan =
  | { kind: "own"; what: "cancel" | "measure" | "undo" | "redo" | "delete" | "fit" | "ring" | "save" | "browse" }
  | { kind: "run"; id: string }
  | { kind: "say"; text: string };
const OWN: Record<string, Extract<SheetKeyPlan, { kind: "own" }>["what"]> = { cancel: "cancel", dimension: "measure", undo: "undo", redo: "redo", delete: "delete", fitAll: "fit", ring: "ring", save: "save", open: "browse" };
/** The plan for the action a key press is (`keymap.ts`, `keyAction`), or null when the key is no action's. */
export function sheetKeyPlan(action: string | null): SheetKeyPlan | null {
  if (action === null) return null;
  const row = KEY_ACTIONS.find((a) => a.id === action);
  if (!row) return null;
  if (!(action in ON_SHEET)) return { kind: "say", text: `${row.label}: ${otherContext("model")}` };
  const own = OWN[action];
  if (own) return { kind: "own", what: own };
  return row.run !== undefined ? { kind: "run", id: row.run } : null;
}
/**
 * A window over the sheet that has the keys to itself (`in_2737`, `in_2739`): a question (a dialog), the Save window, the Settings page (a key pressed there is being set) and the Add views window. While one
 * is open the sheet's keys do nothing at all: each of these has its own listener.
 */
export const sheetKeysStandDown = (open: { dialog: boolean; save: boolean; settings: boolean; addViews: boolean }): boolean => open.dialog || open.save || open.settings || open.addViews;
/** The keys of a list that is open over the sheet (the ring, the ⋯ list). The page works the list with them itself (`listKeyPlan`): none of them goes on to the model behind the sheet. Any other key is the sheet's. */
export const isListKey = (key: string): boolean => /^(ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Enter|Escape|Tab)$/.test(key);
/** What a list key does to the list open over a sheet: `step` lights the next or the previous row or bubble, `choose` takes the lit one, `close` puts the list away, `none` is swallowed (the list stays, nothing else happens). */
export type ListKeyPlan = { kind: "step"; dir: 1 | -1 } | { kind: "choose" } | { kind: "close" } | { kind: "none" };
/**
 * A list key (`isListKey`) pressed with the ring or the ⋯ list open over a sheet, as the same list is worked in the model (`main.ts`, `dispatch`): the ⋯ list is a column, so Down and Up step it and Left and
 * Right are nothing; the ring is a circle, so Right and Down go on and Left and Up go back. Enter chooses, Esc closes the list and nothing more (not a tool or a selection of the sheet, and nothing of the model
 * behind it); Tab is nothing. A key that is no list key is `none` too.
 */
export function listKeyPlan(key: string, list: "ring" | "menu"): ListKeyPlan {
  if (key === "Enter") return { kind: "choose" };
  if (key === "Escape") return { kind: "close" };
  if (key === "ArrowDown") return { kind: "step", dir: 1 };
  if (key === "ArrowUp") return { kind: "step", dir: -1 };
  if (list === "ring" && key === "ArrowRight") return { kind: "step", dir: 1 };
  if (list === "ring" && key === "ArrowLeft") return { kind: "step", dir: -1 };
  return { kind: "none" };
}

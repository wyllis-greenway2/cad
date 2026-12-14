import { lengthSetText } from "../shared/units.ts";
import type { Context, Where } from "./context.ts";
import { inContext, otherContext } from "./context.ts";
// The rows of the ⋯ list, always all there and dimmed when one cannot be used (`in_661`): the lists, import, export, Fabricate, and the settings page (the view, the mouse and the keyboard are there, `dec_settings_page`).
export interface AppRow { id: string; label: string; enabled: boolean; why: string | null; /** an icon other than the row's usual one (the Save row's warning) */ icon?: string; /** words at the row's end (how the work stands, on Save…) */ detail?: string; /** the icon and the words are a warning (yellow) */ warn?: boolean }
/** The icon each row of the ⋯ lists has (`in_2759`; the app's own set, `ui/icons.ts`); rows with no entry have none. */
const ROW_ICON: Record<string, string> = { import: "open", export: "save", fabricate: "scissors", learn: "help", settings: "settings", projectnew: "add", browse: "open", recents: "history", parameters: "constraint", settingspage: "settings", projectrename: "pencil", clearAnswers: "trash", laser: "scissors", laserLayers: "parts", laserTable: "rack", "hard:clearance": "hard" };
export const rowIcon = (id: string): string | undefined => ROW_ICON[id];
/** Where each row of the ⋯ list is for (`dec_contexts`): the rest are for both. */
const ROW_WHERE: Record<string, Where> = { fabricate: "model", learn: "model", drawscale: "drawing" };
const forContext = (rows: AppRow[], context: Context): AppRow[] => rows.map((r) => { const w = ROW_WHERE[r.id] ?? "both"; return inContext(w, context) ? r : { ...r, enabled: false, why: otherContext(w) }; });
export const appRows = (build = "", can: { export?: boolean; /** how the work stands, shown on the Save row (`in_2759`); `warn`: the browser cannot keep it */ save?: { text: string; warn: boolean }; /** a drawing is open (`dec_drawings`): the row that opens drawings is the way back to the model */ drawing?: boolean; /** Learn mode is on (`dec_learn_guide`) */ learn?: boolean; /** the kernel's answers are kept between sessions (`dec_description_cache`): a row to forget them */ clearAnswers?: boolean } = {}): AppRow[] => forContext([
  { id: "import", label: "Open…", enabled: true, why: null }, // (the projects kept in this browser, to open, and a way to browse the file system for a file: a project or a model to bring in; it takes the place of Import… and of Projects…, `in_2728`)
  { id: "export", label: "Save…", enabled: can.export ?? true, why: "nothing to save yet", ...(can.save ? { detail: can.save.text, ...(can.save.warn ? { icon: "warn", warn: true } : {}) } : {}) }, // (every file going out, a project first: Export…, renamed `in_2728`)
  { id: "drawings", label: can.drawing ? "3D modeling" : "Drawings", enabled: true, why: null, icon: can.drawing ? "body" : "insertfile" }, // (sheets of views of the model: the front, top and right of a part with its title block; worked on with the panel and the ring, `dec_drawings`)
  { id: "drawscale", label: "Scale…", enabled: true, why: null, icon: "scale" }, // (a drawing: the scale of the selected view, typed; in the ring too, `in_2762`)
  { id: "fabricate", label: "Fabricate", enabled: true, why: null }, // (a list of its own: the laser, `in_1083`)
  { id: "learn", label: can.learn ? "Close tutorial" : "Open tutorial", enabled: true, why: null }, // (the guide that teaches the app: tags with a little animation, a bar at the top; `dec_learn_guide`)
  { id: "settings", label: "Settings", enabled: true, why: null }, // (the options of the view, the mouse and the keyboard, and the number system are on their own page, `in_661`; the list of shortcuts is the Keyboard part of that page and has no row of its own here: "lets move shortcuts under settings", `in_2704`)
  { id: "build", label: build ? `Build ${build}` : "Build", enabled: false, why: "which version of the app this page is running" },
], can.drawing ? "drawing" : "model");
/** The list under Fabricate in the ⋯ list: what is made from a drawing with a laser, and the clearance of the whole model (`in_1083`, `in_1097`; the material and the fastener tool are in the ring, Shape, Fabricate). */
export const fabricateRows = (can: { laser?: boolean; laserLayers?: boolean; laserTable?: boolean } = {}, clearance = 0): AppRow[] => [
  { id: "laser", label: "Laser cut…", enabled: can.laser ?? true, why: "draw something, or select a sketch first" },
  { id: "laserLayers", label: "Laser layers…", enabled: can.laserLayers ?? true, why: "select lines or a figure of the drawing first" },
  ...(can.laserTable ? [{ id: "laserTable", label: "Laser table…", enabled: true, why: null }] : []),
  { id: "hard:clearance", label: `Clearance ${lengthSetText(clearance)}`, enabled: true, why: null }, // (the gap of the whole model for parts that fit one another, stepped through a few small values on each press: Fabricate, `in_1097`)
];
/**
 * The list under Settings in the ⋯ list (`in_2122`): the named numbers of the model and the settings page, the cache, and the project's name (`in_2751`). Deleting is the trash can on a row of Recents (`in_2752`). `name` is the open project's.
 */
export const settingsRows = (can: { /** the kernel's answers are kept between sessions (`dec_description_cache`): a row to forget them */ clearAnswers?: boolean; name?: string } = {}): AppRow[] => [
  { id: "parameters", label: "Parameters", enabled: true, why: null },
  { id: "settingspage", label: "Settings page", enabled: true, why: null },
  { id: "clearAnswers", label: "Clear cache", enabled: !!can.clearAnswers, why: "no kept answers in this page" }, // (moved here from the ⋯ list, `in_2147`)
  { id: "projectrename", label: `Rename this project${can.name ? ` (${can.name})` : ""}…`, enabled: true, why: null },
];
/**
 * The list under Open… (`in_2751`): a new project, a file of the file system, and Recents, the projects kept here (a list of its own, where a choice opens that project). Nothing here deletes or renames:
 * those are in the list under Settings.
 */
export const openRows = (): AppRow[] => [
  { id: "projectnew", label: "New project", enabled: true, why: null },
  { id: "browse", label: "Browse files…", enabled: true, why: null },
  { id: "recents", label: "Recents", enabled: true, why: null },
]; // (Back up all projects is a format of Save…, `in_2748`: a file going out)
export type ScrollMode = "auto" | "pan" | "zoom";
export const isScrollMode = (s: string | null): s is ScrollMode => s === "auto" || s === "pan" || s === "zoom";
